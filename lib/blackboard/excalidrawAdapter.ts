import {
  CompiledLesson,
  CompiledStroke,
  CompiledTextItem,
  StrokePoint,
} from "./types";

// Excalidraw FontFamily ID 5 = Excalifont (their iconic handwritten font)
const EXCALIFONT_FAMILY = 5;

export interface ExcalidrawFreeDrawElementLike {
  id: string;
  type: "freedraw";
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  strokeColor: string;
  backgroundColor: string;
  fillStyle: "solid";
  strokeWidth: number;
  strokeStyle: "solid";
  roughness: number;
  opacity: number;
  groupIds: string[];
  frameId: null;
  index: string | null;
  roundness: null;
  seed: number;
  version: number;
  versionNonce: number;
  isDeleted: boolean;
  boundElements: null;
  updated: number;
  link: null;
  locked: boolean;
  points: [number, number][];
  pressures: number[];
  simulatePressure: boolean;
  lastCommittedPoint: [number, number] | null;
}

export interface ExcalidrawTextElementLike {
  id: string;
  type: "text";
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  strokeColor: string;
  backgroundColor: string;
  fillStyle: "solid";
  strokeWidth: number;
  strokeStyle: "solid";
  roughness: number;
  opacity: number;
  groupIds: string[];
  frameId: null;
  index: string | null;
  roundness: null;
  seed: number;
  version: number;
  versionNonce: number;
  isDeleted: boolean;
  boundElements: null;
  updated: number;
  link: null;
  locked: boolean;
  text: string;
  originalText: string;
  fontSize: number;
  fontFamily: number;
  textAlign: "left" | "center" | "right";
  verticalAlign: "top" | "middle" | "bottom";
  containerId: null;
  autoResize: boolean;
  lineHeight: number;
}

export type ExcalidrawBoardElement =
  | ExcalidrawFreeDrawElementLike
  | ExcalidrawTextElementLike;

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2147483647;
}

function sliceStrokePoints(stroke: CompiledStroke, maxLength: number): StrokePoint[] {
  if (maxLength >= stroke.totalLength) {
    return stroke.points;
  }

  const out: StrokePoint[] = [];
  const { points, cumulativeLengths } = stroke;
  if (points.length === 0) return out;

  out.push(points[0]);
  for (let i = 1; i < points.length; i++) {
    const prevLen = cumulativeLengths[i - 1];
    const currLen = cumulativeLengths[i];
    if (currLen <= maxLength) {
      out.push(points[i]);
    } else {
      const segLen = Math.max(0.0001, currLen - prevLen);
      const frac = Math.max(0, Math.min(1, (maxLength - prevLen) / segLen));
      const p1 = points[i - 1];
      const p2 = points[i];
      out.push({
        x: p1.x + (p2.x - p1.x) * frac,
        y: p1.y + (p2.y - p1.y) * frac,
        pressure: p1.pressure + (p2.pressure - p1.pressure) * frac,
      });
      break;
    }
  }
  return out;
}

// Excalidraw's perfect-freehand uses `size = strokeWidth * 4.25`.
// Keep slashes, boxes, fraction bars, and divider lines crisp (~2.6..3.8px)
// so they match Excalifont's pen weight instead of looking like a thick marker.
function toExcalidrawStrokeWidth(baseWidth: number): number {
  return Math.max(0.58, Math.min(0.95, baseWidth / 6.2));
}

function createFreeDrawElement(
  stroke: CompiledStroke,
  pts: StrokePoint[],
  version: number
): ExcalidrawFreeDrawElementLike {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 1;
    maxY = 1;
  }

  const localPoints: [number, number][] = pts.map((p) => [p.x - minX, p.y - minY]);
  const pressures: number[] = pts.map((p) => p.pressure);
  const seed = hashSeed(stroke.id);

  return {
    id: `ai-${stroke.id}`,
    type: "freedraw",
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
    angle: 0,
    strokeColor: stroke.color,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: toExcalidrawStrokeWidth(stroke.baseWidth),
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [`step-${stroke.stepIndex}`],
    frameId: null,
    index: null,
    roundness: null,
    seed,
    version,
    versionNonce: (seed + version * 7919) % 2147483647,
    isDeleted: false,
    boundElements: null,
    updated: version,
    link: null,
    locked: false,
    points: localPoints,
    pressures,
    simulatePressure: false,
    lastCommittedPoint: localPoints[localPoints.length - 1] ?? null,
  };
}

let measureCtx: CanvasRenderingContext2D | null = null;

function measureExcalifontWidth(text: string, fontSize: number): number {
  if (typeof document !== "undefined") {
    if (!measureCtx) {
      const c = document.createElement("canvas");
      measureCtx = c.getContext("2d");
    }
    if (measureCtx) {
      measureCtx.font = `${fontSize}px "Excalifont", "Virgil", cursive`;
      const measured = measureCtx.measureText(text).width;
      if (measured > 0) return measured + 6;
    }
  }
  const charCount = Math.max(1, [...text].length);
  return Math.max(fontSize * 0.65, charCount * fontSize * 0.56);
}

function createTextElement(
  item: CompiledTextItem,
  visibleText: string,
  version: number
): ExcalidrawTextElementLike {
  const seed = hashSeed(item.id);
  const lineHeight = 1.25;
  const fullWidth = measureExcalifontWidth(item.text, item.fontSize);
  const visibleWidth = measureExcalifontWidth(visibleText, item.fontSize);
  const estHeight = item.fontSize * lineHeight;
  // For centered items (fraction numerator/denominator), anchor around item.x as center
  const posX = item.textAlign === "center" ? item.x - fullWidth / 2 : item.x;

  return {
    id: `ai-${item.id}`,
    type: "text",
    x: posX,
    y: item.y,
    width: Math.max(visibleWidth, item.fontSize * 0.6),
    height: estHeight,
    angle: 0,
    strokeColor: item.color,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [`step-${item.stepIndex}`],
    frameId: null,
    index: null,
    roundness: null,
    seed,
    version,
    versionNonce: (seed + version * 7919) % 2147483647,
    isDeleted: false,
    boundElements: null,
    updated: version,
    link: null,
    locked: false,
    text: visibleText,
    originalText: visibleText,
    fontSize: item.fontSize,
    fontFamily: EXCALIFONT_FAMILY,
    textAlign: item.textAlign,
    verticalAlign: "top",
    containerId: null,
    autoResize: true,
    lineHeight,
  };
}

export class ExcalidrawStrokeCache {
  private completedCache = new Map<string, ExcalidrawBoardElement>();
  private activeVersions = new Map<string, number>();
  private lastTextLengths = new Map<string, number>();

  clear() {
    this.completedCache.clear();
    this.activeVersions.clear();
    this.lastTextLengths.clear();
  }

  buildElementsAtTime(
    compiled: CompiledLesson,
    currentTimeMs: number
  ): {
    elements: ExcalidrawBoardElement[];
    activeElement: ExcalidrawBoardElement | null;
    completedCount: number;
  } {
    const elements: ExcalidrawBoardElement[] = [];
    const itemStepIndices: number[] = [];
    let activeElement: ExcalidrawBoardElement | null = null;
    let activeStepIndex = -1;
    let completedCount = 0;

    for (const item of compiled.items) {
      if (currentTimeMs < item.startTime) break;

      if (item.kind === "text") {
        if (currentTimeMs >= item.endTime) {
          let cached = this.completedCache.get(item.id);
          if (!cached) {
            const nextVer = (this.activeVersions.get(item.id) ?? 1) + 1;
            cached = createTextElement(item, item.text, nextVer);
            this.completedCache.set(item.id, cached);
          }
          elements.push(cached);
          itemStepIndices.push(item.stepIndex);
          completedCount++;
        } else {
          const chars = [...item.text];
          const progress =
            (currentTimeMs - item.startTime) /
            Math.max(1, item.endTime - item.startTime);
          const count = Math.max(1, Math.ceil(chars.length * progress));
          const visibleText = chars.slice(0, count).join("");

          const prevCount = this.lastTextLengths.get(item.id) ?? 0;
          let ver = this.activeVersions.get(item.id) ?? 1;
          if (count !== prevCount) {
            ver++;
            this.activeVersions.set(item.id, ver);
            this.lastTextLengths.set(item.id, count);
          }

          const el = createTextElement(item, visibleText, ver);
          elements.push(el);
          itemStepIndices.push(item.stepIndex);
          activeElement = el;
          activeStepIndex = item.stepIndex;
        }
      } else {
        if (currentTimeMs >= item.endTime) {
          let cached = this.completedCache.get(item.id);
          if (!cached) {
            const nextVer = (this.activeVersions.get(item.id) ?? 1) + 1;
            cached = createFreeDrawElement(item, item.points, nextVer);
            this.completedCache.set(item.id, cached);
          }
          elements.push(cached);
          itemStepIndices.push(item.stepIndex);
          completedCount++;
        } else {
          const progress =
            (currentTimeMs - item.startTime) /
            Math.max(1, item.endTime - item.startTime);
          const drawLen = item.totalLength * Math.max(0, Math.min(1, progress));
          const sliced = sliceStrokePoints(item, drawLen);
          if (sliced.length >= 2) {
            const nextVer = (this.activeVersions.get(item.id) ?? 0) + 1;
            this.activeVersions.set(item.id, nextVer);
            const el = createFreeDrawElement(item, sliced, nextVer);
            elements.push(el);
            itemStepIndices.push(item.stepIndex);
            activeElement = el;
            activeStepIndex = item.stepIndex;
          }
        }
      }
    }

    // Focus Spotlight: while actively writing a step, gently dim earlier completed steps to 48%
    // so the student's eye locks onto the active chalk; returns to 100% automatically when done.
    if (activeElement && activeStepIndex > 0) {
      for (let i = 0; i < elements.length; i++) {
        if (itemStepIndices[i] < activeStepIndex) {
          const el = elements[i];
          elements[i] = {
            ...el,
            opacity: 48,
            version: el.version + 1,
            versionNonce: (el.versionNonce + 31) % 2147483647,
          };
        }
      }
    }

    return { elements, activeElement, completedCount };
  }
}

export function isAiElementId(id: string): boolean {
  return id.startsWith("ai-");
}
