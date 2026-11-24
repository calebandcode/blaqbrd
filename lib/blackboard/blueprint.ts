import { InkColor, LayoutColumn, MathBlock } from "./types";

const VALID_COLORS = new Set<InkColor>(["white", "red", "yellow", "cyan", "green"]);
const VALID_COLS = new Set<LayoutColumn>(["header", "center", "left", "right", "note"]);

export interface VerifiedLessonStep {
  stepNumber: number;
  label: string;
  narrationGuide: string;
  blocks: MathBlock[];
}

export interface VerifiedLessonBlueprint {
  title: string;
  layout: "single" | "two-column";
  steps: VerifiedLessonStep[];
}

function sanitizeColor(c: unknown, fallback: InkColor = "white"): InkColor {
  return typeof c === "string" && VALID_COLORS.has(c as InkColor)
    ? (c as InkColor)
    : fallback;
}

function sanitizeCol(c: unknown): LayoutColumn | undefined {
  return typeof c === "string" && VALID_COLS.has(c as LayoutColumn)
    ? (c as LayoutColumn)
    : undefined;
}

export function sanitizeMathBlock(raw: Record<string, unknown>): MathBlock | null {
  const col = sanitizeCol(raw.col);
  switch (raw.type) {
    case "equation":
      if (typeof raw.text !== "string" || !raw.text.trim()) return null;
      return {
        type: "equation",
        col,
        text: raw.text.slice(0, 90),
        color: sanitizeColor(raw.color, "white"),
      };
    case "note":
      if (typeof raw.text !== "string" || !raw.text.trim()) return null;
      return {
        type: "note",
        col: col ?? "note",
        text: raw.text.slice(0, 70),
        color: sanitizeColor(raw.color, "cyan"),
        boxed: Boolean(raw.boxed),
      };
    case "stackedCancel":
      if (
        typeof raw.leftTerm !== "string" ||
        typeof raw.topNum !== "string" ||
        typeof raw.rhs !== "string" ||
        typeof raw.botNum !== "string"
      ) {
        return null;
      }
      return {
        type: "stackedCancel",
        col,
        leftTerm: raw.leftTerm.slice(0, 24),
        topSign: raw.topSign === "-" ? "-" : "+",
        topNum: raw.topNum.slice(0, 16),
        rhs: raw.rhs.slice(0, 24),
        botSign: raw.botSign === "-" ? "-" : "+",
        botNum: raw.botNum.slice(0, 16),
        opColor: "red",
        slashColor: "red",
      };
    case "divide":
      if (
        typeof raw.lhsNum !== "string" ||
        typeof raw.lhsDen !== "string" ||
        typeof raw.rhsNum !== "string" ||
        typeof raw.rhsDen !== "string"
      ) {
        return null;
      }
      return {
        type: "divide",
        col,
        lhsNum: raw.lhsNum.slice(0, 24),
        lhsDen: raw.lhsDen.slice(0, 16),
        rhsNum: raw.rhsNum.slice(0, 24),
        rhsDen: raw.rhsDen.slice(0, 16),
        cancel:
          typeof raw.cancel === "string" && raw.cancel.trim()
            ? raw.cancel.slice(0, 12)
            : undefined,
        slashColor: "red",
      };
    case "arrow":
      return { type: "arrow", col, color: sanitizeColor(raw.color, "white") };
    case "answer":
      if (typeof raw.text !== "string" || !raw.text.trim()) return null;
      return {
        type: "answer",
        col,
        text: raw.text.slice(0, 80),
        boxColor: sanitizeColor(raw.boxColor, "red"),
      };
    case "graph": {
      const rawCurves = Array.isArray(raw.curves)
        ? (raw.curves as Array<Record<string, unknown>>)
        : [];
      const rawPoints = Array.isArray(raw.points)
        ? (raw.points as Array<Record<string, unknown>>)
        : [];
      return {
        type: "graph",
        col,
        xMin: typeof raw.xMin === "number" ? raw.xMin : -5,
        xMax: typeof raw.xMax === "number" ? raw.xMax : 5,
        yMin: typeof raw.yMin === "number" ? raw.yMin : -5,
        yMax: typeof raw.yMax === "number" ? raw.yMax : 5,
        curves: rawCurves
          .filter((c) => typeof c.expr === "string" && c.expr.trim())
          .map((c) => ({
            expr: String(c.expr).slice(0, 60),
            color: sanitizeColor(c.color, "cyan"),
            label: typeof c.label === "string" ? c.label.slice(0, 40) : undefined,
          })),
        points: rawPoints
          .filter((p) => typeof p.x === "number" && typeof p.y === "number")
          .map((p) => ({
            x: Number(p.x),
            y: Number(p.y),
            label: typeof p.label === "string" ? p.label.slice(0, 24) : undefined,
            color: sanitizeColor(p.color, "red"),
          })),
      };
    }
    case "triangle":
      return {
        type: "triangle",
        col,
        kind:
          raw.kind === "equilateral" || raw.kind === "isosceles"
            ? raw.kind
            : "right",
        sideA: typeof raw.sideA === "string" ? raw.sideA.slice(0, 20) : undefined,
        sideB: typeof raw.sideB === "string" ? raw.sideB.slice(0, 20) : undefined,
        sideC: typeof raw.sideC === "string" ? raw.sideC.slice(0, 20) : undefined,
        angleLabel:
          typeof raw.angleLabel === "string" ? raw.angleLabel.slice(0, 12) : undefined,
        color: sanitizeColor(raw.color, "cyan"),
      };
    default:
      return null;
  }
}

/** Compact human-readable preview of a step's blocks so Gemini Live knows exactly what will appear. */
export function summarizeBlocksForVoice(blocks: MathBlock[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case "equation":
          return b.text;
        case "note":
          return `[Note: ${b.text}]`;
        case "stackedCancel":
          return `${b.leftTerm} ${b.topSign} ${b.topNum} = ${b.rhs} (apply ${b.botSign}${b.botNum} to both sides)`;
        case "divide":
          return `(${b.lhsNum})/(${b.lhsDen}) = (${b.rhsNum})/(${b.rhsDen})`;
        case "arrow":
          return "↓";
        case "answer":
          return `[Final Answer: ${b.text}]`;
        case "graph":
          return `[Graph: ${(b.curves ?? []).map((c) => c.label || c.expr).join(", ") || "coordinate plane"}]`;
        case "triangle":
          return `[${b.kind} triangle: ${[b.sideA, b.sideB, b.sideC, b.angleLabel]
            .filter(Boolean)
            .join(", ")}]`;
      }
    })
    .join(" ; ");
}
