import { ExcalidrawStrokeCache } from "./excalidrawAdapter";
import { BoardRect, SemanticLayoutCursor } from "./layoutEngine";
import {
  BlackboardLesson,
  CompiledItem,
  CompiledLesson,
  MathBlock,
} from "./types";

function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Streams semantic math blocks incrementally onto Excalidraw stroke-by-stroke
 * during a real-time Gemini Live voice session.
 */
export class LiveBoardStreamer {
  private cursor: SemanticLayoutCursor;
  private rng = createRng(4219);
  private items: CompiledItem[] = [];
  private cache = new ExcalidrawStrokeCache();
  private lastEndTime = 0;
  private currentTime = 0;
  private blockCounter = 0;
  private rafId: number | null = null;
  private lastTick = 0;
  private onUpdate: (compiled: CompiledLesson, currentTime: number, cache: ExcalidrawStrokeCache) => void;

  private dummyLesson: BlackboardLesson = {
    id: "live-session",
    title: "Live AI Tutor",
    problem: "Live Session",
    topic: "Mathematics",
    layout: "single",
    steps: [],
  };

  constructor(
    onUpdate: (
      compiled: CompiledLesson,
      currentTime: number,
      cache: ExcalidrawStrokeCache
    ) => void
  ) {
    this.cursor = new SemanticLayoutCursor("single");
    this.onUpdate = onUpdate;
  }

  public setUserObstacles(rects: BoardRect[]) {
    this.cursor.setExternalObstacles(rects);
  }

  public setLayout(layout: "single" | "two-column") {
    if (this.items.length === 0) {
      this.cursor = new SemanticLayoutCursor(layout);
      this.dummyLesson.layout = layout;
    }
  }

  public reset(layout: "single" | "two-column" = "single") {
    this.stop();
    this.cursor = new SemanticLayoutCursor(layout);
    this.dummyLesson.layout = layout;
    this.rng = createRng(Date.now() % 100000);
    this.items = [];
    this.cache.clear();
    this.lastEndTime = 0;
    this.currentTime = 0;
    this.blockCounter = 0;
    this.emit();
  }

  public appendBlocks(
    blocks: MathBlock[],
    layout?: "single" | "two-column",
    delayMs = 0
  ) {
    if (layout) {
      this.setLayout(layout);
    }

    const PEN_SPEED_PX_PER_SEC = 560;
    const BASE_PIECE_GAP_MS = 38;
    const BLOCK_GAP_MS = 200;
    const MAX_BLOCK_DURATION_MS = 2800;

    const clampedDelay = Math.max(40, Math.min(8000, delayMs));
    let t = Math.max(this.currentTime + clampedDelay, this.lastEndTime + 80);

    for (const block of blocks) {
      const bId = ++this.blockCounter;
      const pieces = this.cursor.layoutBlock(block, this.rng);

      // Pre-compute natural per-piece durations so huge equations auto-pace to stay synced with voice
      const planned = pieces.map((piece) => {
        if (piece.kind === "text") {
          return {
            piece,
            duration: Math.max(100, piece.text.length * 50),
            cumulativeLengths: [] as number[],
            totalLength: 0,
          };
        }
        const cumulativeLengths: number[] = [0];
        let totalLength = 0;
        for (let i = 1; i < piece.points.length; i++) {
          totalLength += Math.hypot(
            piece.points[i].x - piece.points[i - 1].x,
            piece.points[i].y - piece.points[i - 1].y
          );
          cumulativeLengths.push(totalLength);
        }
        const speed = PEN_SPEED_PX_PER_SEC * (piece.speedMult ?? 1);
        const duration = Math.max(52, Math.min(540, (totalLength / speed) * 1000));
        return { piece, duration, cumulativeLengths, totalLength };
      });

      const rawTotal =
        planned.reduce((sum, p) => sum + p.duration, 0) +
        Math.max(0, planned.length - 1) * BASE_PIECE_GAP_MS;
      const timeScale =
        rawTotal > MAX_BLOCK_DURATION_MS ? MAX_BLOCK_DURATION_MS / rawTotal : 1;
      const gapMs = Math.max(10, Math.round(BASE_PIECE_GAP_MS * timeScale));

      planned.forEach(({ piece, duration, cumulativeLengths, totalLength }, pieceIdx) => {
        const scaledDur = Math.max(24, Math.round(duration * timeScale));
        if (piece.kind === "text") {
          this.items.push({
            kind: "text",
            id: `live-${bId}-${pieceIdx}`,
            x: piece.x,
            y: piece.y,
            text: piece.text,
            fontSize: piece.fontSize,
            textAlign: piece.textAlign,
            color: piece.color,
            stepIndex: bId,
            startTime: t,
            endTime: t + scaledDur,
          });
          t += scaledDur + gapMs;
        } else {
          if (piece.points.length < 2) return;
          this.items.push({
            kind: "stroke",
            id: `live-${bId}-${pieceIdx}`,
            points: piece.points,
            cumulativeLengths,
            totalLength,
            color: piece.color,
            baseWidth: piece.baseWidth,
            stepIndex: bId,
            startTime: t,
            endTime: t + scaledDur,
          });
          t += scaledDur + gapMs;
        }
      });

      t += BLOCK_GAP_MS;
    }

    this.lastEndTime = t;
    this.startLoop();
  }

  /**
   * Drops future-scheduled blocks that haven't started drawing yet
   * (e.g. when the student interrupts the tutor mid-explanation).
   */
  public cancelPending() {
    const cutoff = this.currentTime;
    const kept = this.items.filter((item) => item.startTime <= cutoff);
    if (kept.length === this.items.length) return;
    this.items = kept;
    this.lastEndTime = kept.reduce(
      (maxEnd, item) => Math.max(maxEnd, item.endTime),
      cutoff
    );
    this.emit();
  }

  private getCompiled(): CompiledLesson {
    return {
      lesson: this.dummyLesson,
      items: this.items,
      stepTimings: [],
      totalDuration: Math.max(1000, this.lastEndTime),
    };
  }

  private emit() {
    this.onUpdate(this.getCompiled(), this.currentTime, this.cache);
  }

  private startLoop() {
    if (this.rafId !== null) return;
    this.lastTick = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(80, Math.max(0, now - this.lastTick));
      this.lastTick = now;

      if (this.currentTime < this.lastEndTime) {
        this.currentTime = Math.min(this.lastEndTime, this.currentTime + dt);
        this.emit();
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.emit();
        this.rafId = null;
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
