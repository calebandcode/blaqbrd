// Synced Web Speech API narrator with math-friendly speech normalization.

export function normalizeMathForSpeech(text: string): string {
  return text
    .replace(/f'\(x\)/gi, "f prime of x")
    .replace(/d\/dx/gi, "the derivative with respect to x of")
    .replace(/x\^2|x²/gi, "x squared")
    .replace(/x\^3|x³/gi, "x cubed")
    .replace(/x\^4|x⁴/gi, "x to the fourth")
    .replace(/x\^n|xⁿ/gi, "x to the n")
    .replace(/x\^\{n-1\}|xⁿ⁻¹/gi, "x to the n minus one")
    .replace(/\^(\d+)/g, " to the power of $1")
    .replace(/-3\/2/g, "negative three halves")
    .replace(/5\/4/g, "five fourths")
    .replace(/(\d+)\/(\d+)/g, "$1 over $2")
    .replace(/·/g, " times ")
    .replace(/×/g, " times ")
    .replace(/÷/g, " divided by ")
    .replace(/=/g, " equals ")
    .replace(/\+/g, " plus ")
    .replace(/(^|\s)-(\d)/g, "$1negative $2")
    .replace(/\s-\s/g, " minus ")
    .replace(/\s+/g, " ")
    .trim();
}

export class VoiceNarrator {
  private enabled = true;
  private rate = 1;
  private speaking = false;
  private currentWaiters: Array<() => void> = [];

  public isSupported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isSpeaking(): boolean {
    return this.speaking;
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.stop();
    }
  }

  public setRate(rate: number) {
    this.rate = Math.max(0.5, Math.min(2, rate));
  }

  private pickBestVoice(): SpeechSynthesisVoice | null {
    if (!this.isSupported()) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;

    // Prefer natural English voices (Google US English / Microsoft Aria / Samantha / Natural)
    const preferred =
      voices.find(
        (v) =>
          v.lang.startsWith("en") &&
          /natural|aria|google us english|samantha|jenny|guy/i.test(v.name)
      ) ??
      voices.find((v) => v.lang === "en-US") ??
      voices.find((v) => v.lang.startsWith("en")) ??
      voices[0];

    return preferred ?? null;
  }

  private resolveWaiters() {
    this.speaking = false;
    const waiters = this.currentWaiters;
    this.currentWaiters = [];
    waiters.forEach((fn) => fn());
  }

  public speak(text: string): void {
    if (!this.enabled || !this.isSupported() || !text.trim()) {
      this.resolveWaiters();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const spoken = normalizeMathForSpeech(text);
      const utterance = new SpeechSynthesisUtterance(spoken);
      utterance.rate = this.rate;
      utterance.pitch = 1.0;

      const voice = this.pickBestVoice();
      if (voice) {
        utterance.voice = voice;
      }

      this.speaking = true;
      utterance.onend = () => this.resolveWaiters();
      utterance.onerror = () => this.resolveWaiters();

      window.speechSynthesis.speak(utterance);
    } catch {
      this.resolveWaiters();
    }
  }

  public waitUntilFinished(): Promise<void> {
    if (!this.enabled || !this.speaking) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.currentWaiters.push(resolve);
    });
  }

  public stop() {
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    this.resolveWaiters();
  }
}
