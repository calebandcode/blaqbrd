export type InkColor = "white" | "red" | "yellow" | "cyan" | "green";

export const INK_HEX: Record<InkColor, string> = {
  white: "#f8fafc",
  red: "#ef4444",
  yellow: "#facc15",
  cyan: "#38bdf8",
  green: "#4ade80",
};

export const BOARD_WIDTH = 1200;
export const BOARD_HEIGHT = 700;

export type LayoutColumn = "header" | "center" | "left" | "right" | "note";

export interface GraphCurve {
  expr: string;
  color?: InkColor;
  label?: string;
}

export interface GraphPoint {
  x: number;
  y: number;
  label?: string;
  color?: InkColor;
}

export interface GraphShade {
  expr: string;
  from: number;
  to: number;
  color?: InkColor;
}

export interface GraphAsymptote {
  axis: "x" | "y";
  value: number;
  label?: string;
  color?: InkColor;
}

export interface NumberLinePoint {
  value: number;
  style: "open" | "closed";
  label?: string;
  color?: InkColor;
}

export interface NumberLineInterval {
  from?: number;
  to?: number;
  color?: InkColor;
}

export interface CirclePoint {
  angleDeg: number;
  label?: string;
  color?: InkColor;
}

export type MathBlock =
  | {
      type: "equation";
      col?: LayoutColumn;
      text: string;
      color?: InkColor;
      size?: number;
    }
  | {
      type: "note";
      col?: LayoutColumn;
      text: string;
      color?: InkColor;
      boxed?: boolean;
    }
  | {
      type: "stackedCancel";
      col?: LayoutColumn;
      leftTerm: string;
      topSign: "+" | "-";
      topNum: string;
      rhs: string;
      botSign: "+" | "-";
      botNum: string;
      opColor?: InkColor;
      slashColor?: InkColor;
    }
  | {
      type: "divide";
      col?: LayoutColumn;
      lhsNum: string;
      lhsDen: string;
      rhsNum: string;
      rhsDen: string;
      cancel?: string;
      slashColor?: InkColor;
    }
  | {
      type: "fraction";
      col?: LayoutColumn;
      prefix?: string;
      numerator: string;
      denominator: string;
      suffix?: string;
      color?: InkColor;
      boxed?: boolean;
      boxColor?: InkColor;
    }
  | {
      type: "arrow";
      col?: LayoutColumn;
      color?: InkColor;
    }
  | {
      type: "answer";
      col?: LayoutColumn;
      text: string;
      boxColor?: InkColor;
    }
  | {
      type: "graph";
      col?: LayoutColumn;
      xMin?: number;
      xMax?: number;
      yMin?: number;
      yMax?: number;
      curves?: GraphCurve[];
      points?: GraphPoint[];
      shade?: GraphShade;
      asymptotes?: GraphAsymptote[];
    }
  | {
      type: "triangle";
      col?: LayoutColumn;
      kind?: "right" | "equilateral" | "isosceles";
      sideA?: string;
      sideB?: string;
      sideC?: string;
      angleLabel?: string;
      color?: InkColor;
    }
  | {
      type: "numberLine";
      col?: LayoutColumn;
      min?: number;
      max?: number;
      points?: NumberLinePoint[];
      intervals?: NumberLineInterval[];
      label?: string;
    }
  | {
      type: "table";
      col?: LayoutColumn;
      title?: string;
      headers: string[];
      rows: string[][];
      headerColor?: InkColor;
      color?: InkColor;
    }
  | {
      type: "circle";
      col?: LayoutColumn;
      radiusLabel?: string;
      diameterLabel?: string;
      angleDeg?: number;
      angleLabel?: string;
      showAxes?: boolean;
      points?: CirclePoint[];
      color?: InkColor;
    }
  | {
      type: "matrix";
      col?: LayoutColumn;
      prefix?: string;
      brackets?: "square" | "det";
      rows: string[][];
      suffix?: string;
      color?: InkColor;
      boxed?: boolean;
      boxColor?: InkColor;
    };

export interface LessonStep {
  id: string;
  title: string;
  explanation: string;
  blocks: MathBlock[];
  /** Optional ms offset into recorded Gemini Live audio for exact synced replay. */
  audioOffsetMs?: number;
}

export interface BlackboardLesson {
  id: string;
  title: string;
  problem: string;
  topic: string;
  layout?: "single" | "two-column";
  steps: LessonStep[];
  /** Optional total duration (ms) of recorded Gemini Live audio for saved replays. */
  audioDurationMs?: number;
}

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
}

export interface CompiledStroke {
  kind: "stroke";
  id: string;
  points: StrokePoint[];
  cumulativeLengths: number[];
  totalLength: number;
  color: string;
  baseWidth: number;
  stepIndex: number;
  startTime: number;
  endTime: number;
}

export interface CompiledTextItem {
  kind: "text";
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number;
  textAlign: "left" | "center";
  color: string;
  stepIndex: number;
  startTime: number;
  endTime: number;
}

export type CompiledItem = CompiledStroke | CompiledTextItem;

export interface CompiledStepTiming {
  stepIndex: number;
  startTime: number;
  endTime: number;
}

export interface CompiledLesson {
  lesson: BlackboardLesson;
  items: CompiledItem[];
  stepTimings: CompiledStepTiming[];
  totalDuration: number;
}
