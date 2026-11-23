// Records the Excalidraw pure-black blackboard (static + interactive canvases)
// plus optional Gemini Live audio track into a downloadable .webm video.

export class BlackboardLessonRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private rafId: number | null = null;
  private compositeCanvas: HTMLCanvasElement | null = null;
  private recording = false;

  public isRecording(): boolean {
    return this.recording;
  }

  public start(options?: {
    audioStream?: MediaStream | null;
    filenamePrefix?: string;
    onStop?: () => void;
  }): boolean {
    if (this.recording) return false;
    if (typeof MediaRecorder === "undefined") return false;

    const staticCanvas = document.querySelector<HTMLCanvasElement>(
      ".excalidraw__canvas.static"
    );
    const interactiveCanvas = document.querySelector<HTMLCanvasElement>(
      ".excalidraw__canvas.interactive"
    );

    if (!staticCanvas) return false;

    const width = Math.min(1920, Math.max(640, staticCanvas.width));
    const height = Math.min(1080, Math.max(360, staticCanvas.height));

    const composite = document.createElement("canvas");
    composite.width = width;
    composite.height = height;
    const ctx = composite.getContext("2d");
    if (!ctx) return false;
    this.compositeCanvas = composite;

    const drawComposite = () => {
      if (!this.recording) return;
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, width, height);

      if (staticCanvas.width > 0 && staticCanvas.height > 0) {
        ctx.drawImage(staticCanvas, 0, 0, width, height);
      }
      if (
        interactiveCanvas &&
        interactiveCanvas.width > 0 &&
        interactiveCanvas.height > 0
      ) {
        ctx.drawImage(interactiveCanvas, 0, 0, width, height);
      }
      this.rafId = requestAnimationFrame(drawComposite);
    };

    this.recording = true;
    this.chunks = [];
    drawComposite();

    const videoStream = composite.captureStream(30);
    const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

    if (options?.audioStream) {
      options.audioStream.getAudioTracks().forEach((t) => combinedTracks.push(t));
    }

    const combinedStream = new MediaStream(combinedTracks);
    const preferredMimes = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    const mimeType = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m));

    try {
      const recorder = new MediaRecorder(
        combinedStream,
        mimeType ? { mimeType, videoBitsPerSecond: 3_500_000 } : undefined
      );

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.chunks.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: mimeType || "video/webm" });
        this.chunks = [];
        videoStream.getTracks().forEach((t) => t.stop());

        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
          const prefix = (options?.filenamePrefix || "blaqbrd-lesson")
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, "-")
            .slice(0, 32);
          a.href = url;
          a.download = `${prefix}-${stamp}.webm`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 5000);
        }

        options?.onStop?.();
      };

      this.mediaRecorder = recorder;
      recorder.start(250);
      return true;
    } catch {
      this.stop();
      return false;
    }
  }

  public stop() {
    this.recording = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.mediaRecorder = null;
    this.compositeCanvas = null;
  }
}
