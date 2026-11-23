// IndexedDB storage + lightweight MediaRecorder capture for real Gemini Live audio replay

const DB_NAME = "blaqbrd_audio_db";
const DB_VERSION = 1;
const STORE_NAME = "lesson_audio";

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB"));
  });
}

export async function saveLessonAudio(
  lessonId: string,
  blob: Blob
): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(blob, lessonId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB quota/privacy-mode errors gracefully
  }
}

export async function loadLessonAudio(lessonId: string): Promise<Blob | null> {
  try {
    const db = await openAudioDb();
    const result = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(lessonId);
      req.onsuccess = () =>
        resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function deleteLessonAudio(lessonId: string): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(lessonId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

/**
 * Quietly records the live Gemini AI voice stream (~240 KB/min Opus)
 * so saved lessons replay with the exact original Gemini voice.
 */
export class LiveAudioSessionRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private stopped = false;

  public start(stream: MediaStream): boolean {
    if (typeof MediaRecorder === "undefined") return false;
    try {
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : undefined;

      this.chunks = [];
      this.stopped = false;
      this.startedAt = performance.now();

      const rec = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 32_000,
      });
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.chunks.push(ev.data);
        }
      };
      rec.start(250);
      this.recorder = rec;
      return true;
    } catch {
      this.recorder = null;
      return false;
    }
  }

  public getElapsedMs(): number {
    if (!this.startedAt) return 0;
    return Math.max(0, performance.now() - this.startedAt);
  }

  public stop(): Promise<{ blob: Blob | null; durationMs: number }> {
    const durationMs = Math.round(this.getElapsedMs());
    const rec = this.recorder;
    this.recorder = null;

    if (!rec || this.stopped || rec.state === "inactive") {
      this.stopped = true;
      const blob =
        this.chunks.length > 0
          ? new Blob(this.chunks, { type: "audio/webm" })
          : null;
      this.chunks = [];
      return Promise.resolve({ blob, durationMs });
    }

    this.stopped = true;
    return new Promise((resolve) => {
      rec.onstop = () => {
        const mime = rec.mimeType || "audio/webm";
        const blob =
          this.chunks.length > 0 ? new Blob(this.chunks, { type: mime }) : null;
        this.chunks = [];
        resolve({ blob, durationMs });
      };
      try {
        rec.stop();
      } catch {
        this.chunks = [];
        resolve({ blob: null, durationMs });
      }
    });
  }
}
