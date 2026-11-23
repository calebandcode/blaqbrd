import { SemanticLayoutCursor } from "./layoutEngine";
import {
  BlackboardLesson,
  CompiledItem,
  CompiledLesson,
  CompiledStepTiming,
} from "./types";

// Deterministic PRNG so hand-drawn wobble is organic yet identical on scrub/replay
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

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function compileLesson(lesson: BlackboardLesson): CompiledLesson {
  const rng = createRng(hashString(lesson.id + lesson.problem));
  const cursor = new SemanticLayoutCursor(lesson.layout ?? "single");
  const items: CompiledItem[] = [];
  const stepTimings: CompiledStepTiming[] = [];

  let currentTime = 240;
  const PEN_SPEED_PX_PER_SEC = 450;
  const CHAR_DURATION_MS = 75;
  const PIECE_GAP_MS = 55;
  const BLOCK_GAP_MS = 180;
  const STEP_PAUSE_MS = 620;

  lesson.steps.forEach((step, stepIndex) => {
    if (typeof step.audioOffsetMs === "number") {
      currentTime = Math.max(currentTime, step.audioOffsetMs);
    }
    const stepStart = currentTime;

    step.blocks.forEach((block, blockIdx) => {
      const pieces = cursor.layoutBlock(block, rng);

      pieces.forEach((piece, pieceIdx) => {
        if (piece.kind === "text") {
          const charCount = Math.max(1, [...piece.text].length);
          const duration = Math.max(110, charCount * CHAR_DURATION_MS);
          const startTime = currentTime;
          const endTime = startTime + duration;

          items.push({
            kind: "text",
            id: `${step.id}-${blockIdx}-${pieceIdx}`,
            x: piece.x,
            y: piece.y,
            text: piece.text,
            fontSize: piece.fontSize,
            textAlign: piece.textAlign,
            color: piece.color,
            stepIndex,
            startTime,
            endTime,
          });

          currentTime = endTime + PIECE_GAP_MS;
        } else {
          if (piece.points.length < 2) return;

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
          const duration = Math.max(70, Math.min(800, (totalLength / speed) * 1000));
          const startTime = currentTime;
          const endTime = startTime + duration;

          items.push({
            kind: "stroke",
            id: `${step.id}-${blockIdx}-${pieceIdx}`,
            points: piece.points,
            cumulativeLengths,
            totalLength,
            color: piece.color,
            baseWidth: piece.baseWidth,
            stepIndex,
            startTime,
            endTime,
          });

          currentTime = endTime + PIECE_GAP_MS;
        }
      });

      currentTime += BLOCK_GAP_MS;
    });

    const stepEnd = Math.max(stepStart + 380, currentTime);
    stepTimings.push({ stepIndex, startTime: stepStart, endTime: stepEnd });
    currentTime = stepEnd + STEP_PAUSE_MS;
  });

  return {
    lesson,
    items,
    stepTimings,
    totalDuration: Math.max(1000, currentTime, lesson.audioDurationMs ?? 0),
  };
}
