// Browser AudioWorklet microphone capture (16kHz 16-bit PCM)
// and jitter-free Web Audio playback (24kHz 16-bit PCM) for Gemini Live API.

const RECORDER_WORKLET_CODE = `
class Pcm16RecorderProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetRate = 16000;
    this.inputRate = sampleRate;
    this.ratio = this.inputRate / this.targetRate;
    this.buffer = [];
    this.samplePos = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const channel = input[0];

    while (this.samplePos < channel.length) {
      const idx = Math.floor(this.samplePos);
      const s = Math.max(-1, Math.min(1, channel[idx]));
      this.buffer.push(s < 0 ? s * 0x8000 : s * 0x7fff);
      this.samplePos += this.ratio;
    }
    this.samplePos -= channel.length;

    // Emit ~100ms chunks (1600 samples at 16kHz)
    if (this.buffer.length >= 1600) {
      const pcm16 = new Int16Array(this.buffer.splice(0, 1600));
      this.port.postMessage(pcm16.buffer, [pcm16.buffer]);
    }
    return true;
  }
}
registerProcessor("pcm16-recorder", Pcm16RecorderProcessor);
`;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToInt16Array(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export class LiveAudioRecorder {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private muted = false;

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public async start(onPcmBase64: (base64: string) => void): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    this.ctx = new AudioContext();
    const blob = new Blob([RECORDER_WORKLET_CODE], {
      type: "application/javascript",
    });
    const workletUrl = URL.createObjectURL(blob);

    try {
      await this.ctx.audioWorklet.addModule(workletUrl);
    } finally {
      URL.revokeObjectURL(workletUrl);
    }

    this.sourceNode = this.ctx.createMediaStreamSource(this.stream);
    this.workletNode = new AudioWorkletNode(this.ctx, "pcm16-recorder");

    this.workletNode.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      if (this.muted) return;
      onPcmBase64(arrayBufferToBase64(event.data));
    };

    this.sourceNode.connect(this.workletNode);
  }

  public stop() {
    try {
      this.workletNode?.disconnect();
      this.sourceNode?.disconnect();
      this.stream?.getTracks().forEach((t) => t.stop());
      this.ctx?.close();
    } catch {
      // ignore cleanup errors
    }
    this.workletNode = null;
    this.sourceNode = null;
    this.stream = null;
    this.ctx = null;
  }
}

export class LiveAudioPlayer {
  private ctx: AudioContext | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private keepAliveSource: ConstantSourceNode | null = null;
  private keepAliveGain: GainNode | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private muted = false;
  private onIdleCallback: (() => void) | null = null;

  public setOnIdle(cb: (() => void) | null) {
    this.onIdleCallback = cb;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioContext({ sampleRate: 24000 });
      this.recordDest = this.ctx.createMediaStreamDestination();
      // Keep a silent real-time carrier feeding recordDest so Chrome's MediaRecorder
      // never collapses silent pauses between steps (which would make saved audio drift ahead).
      const keepAlive = this.ctx.createConstantSource();
      keepAlive.offset.value = 0;
      const keepAliveGain = this.ctx.createGain();
      keepAliveGain.gain.value = 0;
      keepAlive.connect(keepAliveGain);
      keepAliveGain.connect(this.recordDest);
      keepAlive.start();
      this.keepAliveSource = keepAlive;
      this.keepAliveGain = keepAliveGain;
      this.nextStartTime = this.ctx.currentTime;
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Returns a MediaStream carrying the AI tutor's live audio for video export. */
  public getAudioStream(): MediaStream {
    this.ensureContext();
    return this.recordDest!.stream;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.clear();
    }
  }

  /**
   * Returns how many milliseconds of already-received AI speech are still queued
   * ahead of real-time playback so board drawings stay synced with the voice.
   */
  public getQueuedAudioMs(): number {
    if (!this.ctx || this.ctx.state === "closed" || this.muted) return 0;
    return Math.max(0, (this.nextStartTime - this.ctx.currentTime) * 1000);
  }

  public enqueuePcm24kBase64(base64: string) {
    if (this.muted || !base64) return;
    const ctx = this.ensureContext();
    const pcm16 = base64ToInt16Array(base64);
    if (pcm16.length === 0) return;

    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) {
      float32[i] = pcm16[i] / 0x8000;
    }

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    if (this.recordDest) {
      source.connect(this.recordDest);
    }

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.01, this.nextStartTime);
    source.start(startAt);
    this.nextStartTime = startAt + buffer.duration;

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.onIdleCallback?.();
      }
    };
  }

  /** Immediately stop playback and clear queued audio (e.g. on barge-in interruption). */
  public clear() {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSources.clear();
    if (this.ctx && this.ctx.state !== "closed") {
      this.nextStartTime = this.ctx.currentTime;
    }
  }

  public destroy() {
    this.clear();
    try {
      this.keepAliveSource?.stop();
      this.keepAliveSource?.disconnect();
      this.keepAliveGain?.disconnect();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.keepAliveSource = null;
    this.keepAliveGain = null;
    this.ctx = null;
  }
}
