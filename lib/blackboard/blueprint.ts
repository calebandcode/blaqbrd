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

/**
 * Normalize accidental LaTeX or function-call math syntax (e.g. \sqrt{...}, sqrt(...), \pm)
 * into clean blackboard unicode symbols so the pen never writes literal "sqrt(" or "\pm".
 */
export function normalizeMathText(input: string): string {
  let s = input.trim();
  // Strip wrapping $...$ if present
  if (s.startsWith("$") && s.endsWith("$") && s.length > 2) {
    s = s.slice(1, -1).trim();
  }

  // Convert Unicode superscripts (e.g. x², x⁴) to ^ syntax for the blackboard glyph engine
  const SUP_MAP: Record<string, string> = {
    "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4",
    "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
    "⁻": "-", "⁺": "+", "ⁿ": "n",
  };
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿ]+/g, (run) => {
    const mapped = [...run].map((ch) => SUP_MAP[ch] ?? ch).join("");
    return mapped.length > 1 ? `^{${mapped}}` : `^${mapped}`;
  });

  // Unwrap LaTeX text wrappers (\text{...}, \mathrm{...}, \textbf{...}, \operatorname{...})
  // so literal "text" never leaks onto the blackboard.
  for (let pass = 0; pass < 4; pass++) {
    const prev = s;
    s = s.replace(/\\(?:text|mathrm|mathbf|textbf|operatorname)\{([^{}]+)\}/g, "$1");
    if (s === prev) break;
  }

  // Replace common LaTeX commands with clean unicode symbols
  s = s
    .replace(/\\\\/g, " ")
    .replace(/\\int\b/g, "∫")
    .replace(/\\sum\b/g, "∑")
    .replace(/\\pm\b/g, "±")
    .replace(/\\times\b/g, "×")
    .replace(/\\cdot\b/g, "·")
    .replace(/\\div\b/g, "÷")
    .replace(/\\leq?\b/g, "≤")
    .replace(/\\geq?\b/g, "≥")
    .replace(/\\neq?\b/g, "≠")
    .replace(/\\approx\b/g, "≈")
    .replace(/\\to\b|\\rightarrow\b/g, "→")
    .replace(/\\pi\b/g, "π")
    .replace(/\\theta\b/g, "θ")
    .replace(/\\alpha\b/g, "α")
    .replace(/\\beta\b/g, "β")
    .replace(/\\Delta\b|\\triangle\b/g, "Δ")
    .replace(/\\parallel\b/g, "∥")
    .replace(/([A-Z]{2})\s*\/\/\s*([A-Z]{2})/g, "$1 ∥ $2")
    .replace(/\\angle\b/g, "∠")
    .replace(/\\cong\b/g, "≅")
    .replace(/\\perp\b/g, "⊥")
    .replace(/\\infty\b/g, "∞")
    .replace(/\^\{\\circ\}|\^\\circ|\\circ\b/g, "°")
    .replace(/\\q?quad\b/g, "  ")
    .replace(/\\[,;:!]/g, " ")
    .replace(/\\left\b|\\right\b/g, "");

  // Iteratively convert nested \sqrt{...} and sqrt(...) innermost-out -> √(...)
  for (let pass = 0; pass < 5; pass++) {
    const prev = s;
    s = s.replace(/\\sqrt\{([^{}]+)\}/g, (_m, inner: string) => {
      const t = inner.trim();
      return /^[a-zA-Z0-9]+$/.test(t) ? `√${t}` : `√(${t})`;
    });
    s = s.replace(/\bsqrt\s*\(([^()]+)\)/gi, (_m, inner: string) => {
      const t = inner.trim();
      return /^[a-zA-Z0-9]+$/.test(t) ? `√${t}` : `√(${t})`;
    });
    if (s === prev) break;
  }
  // Catch any stray bare "sqrt " (e.g. "sqrt 1 + 2i√19") so literal "sqrt" never appears
  s = s.replace(/\\?sqrt\b\s*/gi, "√");

  // Convert any remaining nested \frac{a}{b} (using balanced braces so {1/3} inside denominator works!)
  // and frac(a, b) into clean a/b (parens only if multi-term)
  const formatInlineFrac = (a: string, b: string) => {
    const num = a.trim();
    const den = b.trim();
    const nStr = /^[a-zA-Z0-9πθ]+$/.test(num) ? num : `(${num})`;
    const dStr = /^[a-zA-Z0-9πθ]+$/.test(den) ? den : `(${den})`;
    return `${nStr}/${dStr}`;
  };
  for (let pass = 0; pass < 6; pass++) {
    const idx = s.indexOf("\\frac{");
    if (idx < 0) break;
    const numGroup = readBalanced(s, idx + 5, "{", "}");
    if (!numGroup) break;
    const denGroup = readBalanced(s, numGroup[1], "{", "}");
    if (!denGroup) break;
    s = s.slice(0, idx) + formatInlineFrac(numGroup[0], denGroup[0]) + s.slice(denGroup[1]);
  }
  s = s.replace(/\bfrac\(\s*([^,()]+?)\s*,\s*([^()]+?)\s*\)/gi, (_m, a: string, b: string) =>
    formatInlineFrac(a, b)
  );

  // Catch stray "frac d dx" / "\frac d dx" -> "d/dx"
  s = s.replace(/\\?frac\s*\{?\s*d\s*\}?\s*\{?\s*dx\s*\}?/gi, "d/dx");
  s = s.replace(/\\?frac\s*\{?\s*dy\s*\}?\s*\{?\s*dx\s*\}?/gi, "dy/dx");

  // Collapse extra spaces
  return s.replace(/\s{2,}/g, " ").trim();
}

/** Extract balanced {group} starting at openIdx. Returns [inner, nextIdx] or null. */
function readBalanced(str: string, openIdx: number, openCh: string, closeCh: string): [string, number] | null {
  if (str[openIdx] !== openCh) return null;
  let depth = 0;
  for (let i = openIdx; i < str.length; i++) {
    if (str[i] === openCh) depth++;
    else if (str[i] === closeCh) {
      depth--;
      if (depth === 0) {
        return [str.slice(openIdx + 1, i), i + 1];
      }
    }
  }
  return null;
}

/**
 * If an equation/note text contains a top-level \frac{num}{den} or frac(num, den),
 * auto-upgrade it into a real stacked `fraction` block.
 */
function tryParseFractionFromText(
  rawText: string,
  col: LayoutColumn | undefined,
  color: InkColor,
  boxed: boolean,
  boxColor?: InkColor
): MathBlock | null {
  const s = rawText.trim();

  // Case 1: \frac{num}{den}
  const latexIdx = s.indexOf("\\frac{");
  if (latexIdx >= 0) {
    const numGroup = readBalanced(s, latexIdx + 5, "{", "}");
    if (numGroup) {
      const denGroup = readBalanced(s, numGroup[1], "{", "}");
      if (denGroup) {
        const prefix = normalizeMathText(s.slice(0, latexIdx));
        const suffix = normalizeMathText(s.slice(denGroup[1]));
        return {
          type: "fraction",
          col,
          prefix: prefix ? prefix.slice(0, 32) : undefined,
          numerator: normalizeMathText(numGroup[0]).slice(0, 64),
          denominator: normalizeMathText(denGroup[0]).slice(0, 48),
          suffix: suffix ? suffix.slice(0, 64) : undefined,
          color,
          boxed,
          boxColor: boxed ? (boxColor ?? color) : undefined,
        };
      }
    }
  }

  // Case 2: frac(num, den)
  const fracMatch = /\bfrac\(/i.exec(s);
  if (fracMatch) {
    const startIdx = fracMatch.index;
    const parenIdx = startIdx + fracMatch[0].length - 1;
    const group = readBalanced(s, parenIdx, "(", ")");
    if (group) {
      // Find top-level comma separating numerator and denominator
      const inner = group[0];
      let depth = 0;
      let commaIdx = -1;
      for (let i = 0; i < inner.length; i++) {
        const ch = inner[i];
        if (ch === "(" || ch === "{" || ch === "[") depth++;
        else if (ch === ")" || ch === "}" || ch === "]") depth--;
        else if (ch === "," && depth === 0) {
          commaIdx = i;
          break;
        }
      }
      if (commaIdx > 0) {
        const prefix = normalizeMathText(s.slice(0, startIdx));
        const num = normalizeMathText(inner.slice(0, commaIdx));
        const den = normalizeMathText(inner.slice(commaIdx + 1));
        const suffix = normalizeMathText(s.slice(group[1]));
        if (num && den) {
          return {
            type: "fraction",
            col,
            prefix: prefix ? prefix.slice(0, 32) : undefined,
            numerator: num.slice(0, 64),
            denominator: den.slice(0, 48),
            suffix: suffix ? suffix.slice(0, 64) : undefined,
            color,
            boxed,
            boxColor: boxed ? (boxColor ?? color) : undefined,
          };
        }
      }
    }
  }

  return null;
}

/**
 * If an equation writes a literal 2D matrix like "A = [[3, 2], [1, 4]]",
 * auto-upgrade it into a real bracketed `matrix` block.
 */
function tryParseMatrixFromText(
  rawText: string,
  col: LayoutColumn | undefined,
  color: InkColor
): MathBlock | null {
  const m = rawText.match(/^(.*?)(\[\s*\[[^\]]+\](?:\s*,\s*\[[^\]]+\])+\s*\])(.*)$/);
  if (!m) return null;
  const prefix = normalizeMathText(m[1]);
  const matrixStr = m[2];
  const suffix = normalizeMathText(m[3]);
  // Don't partially upgrade an equation that contains a second inline matrix in its suffix
  if (/\[\s*\[/.test(suffix)) return null;
  const rowMatches = [...matrixStr.slice(1, -1).matchAll(/\[([^\]]+)\]/g)];
  const rows = rowMatches
    .slice(0, 4)
    .map((rm) =>
      rm[1]
        .split(",")
        .slice(0, 4)
        .map((cell) => normalizeMathText(cell).slice(0, 32))
    )
    .filter((r) => r.length > 0);
  if (rows.length < 2) return null;
  const isDet = /\bdet\b/i.test(prefix);
  return {
    type: "matrix",
    col,
    prefix: prefix ? prefix.slice(0, 24) : undefined,
    brackets: isDet ? "det" : "square",
    rows,
    suffix: suffix ? suffix.slice(0, 24) : undefined,
    color,
  };
}

export function sanitizeMathBlock(raw: Record<string, unknown>): MathBlock | null {
  const col = sanitizeCol(raw.col);
  switch (raw.type) {
    case "equation": {
      if (typeof raw.text !== "string" || !raw.text.trim()) return null;
      // Keep main derivation lines crisp white chalk; reserve color for side notes & highlights
      const eqColor = col === "note" ? sanitizeColor(raw.color, "cyan") : "white";
      const upgradedMatrix = tryParseMatrixFromText(raw.text, col, eqColor);
      if (upgradedMatrix) return upgradedMatrix;
      const upgradedFraction = tryParseFractionFromText(raw.text, col, eqColor, false);
      if (upgradedFraction) return upgradedFraction;
      return {
        type: "equation",
        col,
        text: normalizeMathText(raw.text).slice(0, 90),
        color: eqColor,
      };
    }
    case "note": {
      if (typeof raw.text !== "string" || !raw.text.trim()) return null;
      const noteColor = sanitizeColor(raw.color, "cyan");
      const noteCol = col ?? "note";
      const upgradedFraction = tryParseFractionFromText(
        raw.text,
        noteCol,
        noteColor,
        Boolean(raw.boxed)
      );
      if (upgradedFraction) return upgradedFraction;
      return {
        type: "note",
        col: noteCol,
        text: normalizeMathText(raw.text).slice(0, 70),
        color: noteColor,
        boxed: Boolean(raw.boxed),
      };
    }
    case "stackedCancel": {
      if (
        typeof raw.leftTerm !== "string" ||
        typeof raw.topNum !== "string" ||
        typeof raw.rhs !== "string" ||
        typeof raw.botNum !== "string"
      ) {
        return null;
      }
      const botSign: "+" | "-" = raw.botSign === "-" ? "-" : "+";
      const rawTopSign: "+" | "-" = raw.topSign === "-" ? "-" : "+";
      // Cancellation requires opposite signs (+3/-3 or -5/+5); if duplicated, invert topSign from botSign.
      const topSign: "+" | "-" =
        rawTopSign === botSign ? (botSign === "-" ? "+" : "-") : rawTopSign;
      return {
        type: "stackedCancel",
        col,
        leftTerm: raw.leftTerm.slice(0, 24),
        topSign,
        topNum: raw.topNum.slice(0, 16),
        rhs: raw.rhs.slice(0, 24),
        botSign,
        botNum: raw.botNum.slice(0, 16),
        opColor: "red",
        slashColor: "red",
      };
    }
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
    case "fraction":
      if (
        typeof raw.numerator !== "string" ||
        !raw.numerator.trim() ||
        typeof raw.denominator !== "string" ||
        !raw.denominator.trim()
      ) {
        return null;
      }
      return {
        type: "fraction",
        col,
        prefix:
          typeof raw.prefix === "string" && raw.prefix.trim()
            ? normalizeMathText(raw.prefix).slice(0, 32)
            : undefined,
        numerator: normalizeMathText(raw.numerator).slice(0, 64),
        denominator: normalizeMathText(raw.denominator).slice(0, 48),
        suffix:
          typeof raw.suffix === "string" && raw.suffix.trim()
            ? normalizeMathText(raw.suffix).slice(0, 64)
            : undefined,
        color: sanitizeColor(raw.color, "white"),
        boxed: Boolean(raw.boxed),
        boxColor: raw.boxColor ? sanitizeColor(raw.boxColor, "red") : undefined,
      };
    case "arrow":
      return { type: "arrow", col, color: sanitizeColor(raw.color, "white") };
    case "answer": {
      if (typeof raw.text !== "string" || !raw.text.trim()) return null;
      const ansBoxColor = sanitizeColor(raw.boxColor, "red");
      const upgradedAnswerFraction = tryParseFractionFromText(
        raw.text,
        col,
        "white",
        true,
        ansBoxColor
      );
      if (upgradedAnswerFraction) return upgradedAnswerFraction;
      return {
        type: "answer",
        col,
        text: normalizeMathText(raw.text).slice(0, 80),
        boxColor: ansBoxColor,
      };
    }
    case "graph": {
      const rawCurves = Array.isArray(raw.curves)
        ? (raw.curves as Array<Record<string, unknown>>)
        : [];
      const rawPoints = Array.isArray(raw.points)
        ? (raw.points as Array<Record<string, unknown>>)
        : [];
      const rawAsymptotes = Array.isArray(raw.asymptotes)
        ? (raw.asymptotes as Array<Record<string, unknown>>)
        : [];
      const rawShade =
        raw.shade && typeof raw.shade === "object"
          ? (raw.shade as Record<string, unknown>)
          : null;
      const shade =
        rawShade &&
        typeof rawShade.expr === "string" &&
        rawShade.expr.trim() &&
        typeof rawShade.from === "number" &&
        typeof rawShade.to === "number" &&
        Number.isFinite(rawShade.from) &&
        Number.isFinite(rawShade.to)
          ? {
              expr: rawShade.expr.trim().slice(0, 60),
              from: Number(rawShade.from),
              to: Number(rawShade.to),
              color: sanitizeColor(rawShade.color, "green"),
            }
          : undefined;
      const asymptotes = rawAsymptotes
        .filter(
          (a) =>
            (a.axis === "x" || a.axis === "y") &&
            typeof a.value === "number" &&
            Number.isFinite(a.value)
        )
        .slice(0, 4)
        .map((a) => ({
          axis: a.axis as "x" | "y",
          value: Number(a.value),
          label: typeof a.label === "string" ? a.label.slice(0, 20) : undefined,
          color: sanitizeColor(a.color, "yellow"),
        }));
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
        shade,
        asymptotes: asymptotes.length > 0 ? asymptotes : undefined,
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
    case "numberLine": {
      const min =
        typeof raw.min === "number" && Number.isFinite(raw.min) ? raw.min : -5;
      const max =
        typeof raw.max === "number" && Number.isFinite(raw.max) && raw.max > min
          ? raw.max
          : min + 10;
      const rawPoints = Array.isArray(raw.points)
        ? (raw.points as Array<Record<string, unknown>>)
        : [];
      const rawIntervals = Array.isArray(raw.intervals)
        ? (raw.intervals as Array<Record<string, unknown>>)
        : [];
      return {
        type: "numberLine",
        col,
        min,
        max,
        points: rawPoints
          .filter((p) => typeof p.value === "number" && Number.isFinite(p.value))
          .slice(0, 6)
          .map((p) => ({
            value: Number(p.value),
            style: p.style === "open" ? "open" : "closed",
            label: typeof p.label === "string" ? p.label.slice(0, 16) : undefined,
            color: sanitizeColor(p.color, "red"),
          })),
        intervals: rawIntervals
          .filter(
            (iv) =>
              (typeof iv.from === "number" && Number.isFinite(iv.from)) ||
              (typeof iv.to === "number" && Number.isFinite(iv.to))
          )
          .slice(0, 4)
          .map((iv) => ({
            from:
              typeof iv.from === "number" && Number.isFinite(iv.from)
                ? Number(iv.from)
                : undefined,
            to:
              typeof iv.to === "number" && Number.isFinite(iv.to)
                ? Number(iv.to)
                : undefined,
            color: sanitizeColor(iv.color, "cyan"),
          })),
        label:
          typeof raw.label === "string" && raw.label.trim()
            ? raw.label.trim().slice(0, 48)
            : undefined,
      };
    }
    case "table": {
      const headers = Array.isArray(raw.headers)
        ? raw.headers
            .filter((h): h is string => typeof h === "string" && h.trim().length > 0)
            .map((h) => h.trim().slice(0, 18))
            .slice(0, 5)
        : [];
      const rows = Array.isArray(raw.rows)
        ? (raw.rows as unknown[])
            .filter((r): r is unknown[] => Array.isArray(r))
            .slice(0, 6)
            .map((r) =>
              r
                .slice(0, Math.max(1, headers.length))
                .map((cell) => String(cell ?? "").trim().slice(0, 18))
            )
        : [];
      if (headers.length === 0 || rows.length === 0) return null;
      return {
        type: "table",
        col,
        title:
          typeof raw.title === "string" && raw.title.trim()
            ? raw.title.trim().slice(0, 48)
            : undefined,
        headers,
        rows,
        headerColor: sanitizeColor(raw.headerColor, "cyan"),
        color: sanitizeColor(raw.color, "white"),
      };
    }
    case "circle": {
      const rawPoints = Array.isArray(raw.points)
        ? (raw.points as Array<Record<string, unknown>>)
        : [];
      return {
        type: "circle",
        col,
        radiusLabel:
          typeof raw.radiusLabel === "string" && raw.radiusLabel.trim()
            ? raw.radiusLabel.trim().slice(0, 20)
            : undefined,
        diameterLabel:
          typeof raw.diameterLabel === "string" && raw.diameterLabel.trim()
            ? raw.diameterLabel.trim().slice(0, 20)
            : undefined,
        angleDeg:
          typeof raw.angleDeg === "number" && Number.isFinite(raw.angleDeg)
            ? raw.angleDeg
            : undefined,
        angleLabel:
          typeof raw.angleLabel === "string" && raw.angleLabel.trim()
            ? raw.angleLabel.trim().slice(0, 16)
            : undefined,
        showAxes: Boolean(raw.showAxes),
        points: rawPoints
          .filter(
            (p) => typeof p.angleDeg === "number" && Number.isFinite(p.angleDeg)
          )
          .slice(0, 8)
          .map((p) => ({
            angleDeg: Number(p.angleDeg),
            label: typeof p.label === "string" ? p.label.slice(0, 24) : undefined,
            color: sanitizeColor(p.color, "yellow"),
          })),
        color: sanitizeColor(raw.color, "cyan"),
      };
    }
    case "matrix": {
      const rows = Array.isArray(raw.rows)
        ? (raw.rows as unknown[])
            .filter((r): r is unknown[] => Array.isArray(r) && r.length > 0)
            .slice(0, 4)
            .map((r) =>
              r.slice(0, 4).map((cell) => normalizeMathText(String(cell ?? "")).slice(0, 32))
            )
        : [];
      if (rows.length === 0) return null;
      return {
        type: "matrix",
        col,
        prefix:
          typeof raw.prefix === "string" && raw.prefix.trim()
            ? normalizeMathText(raw.prefix).slice(0, 24)
            : undefined,
        brackets: raw.brackets === "det" ? "det" : "square",
        rows,
        suffix:
          typeof raw.suffix === "string" && raw.suffix.trim()
            ? normalizeMathText(raw.suffix).slice(0, 24)
            : undefined,
        color: sanitizeColor(raw.color, "white"),
        boxed: Boolean(raw.boxed),
        boxColor: raw.boxColor ? sanitizeColor(raw.boxColor, "red") : undefined,
      };
    }
    default:
      return null;
  }
}

export interface BlueprintVerification {
  checkMethod?: string;
  passed?: boolean;
}

export interface BlueprintQualityReport {
  ok: boolean;
  issues: string[];
}

/**
 * Deterministic quality gate for AI-generated blueprints.
 * Flags skipped steps, failed math self-checks, missing boxed final answers,
 * raw LaTeX leaks, or long prose walls so /api/plan-lesson can auto-retry.
 */
export function evaluateBlueprintQuality(
  blueprint: VerifiedLessonBlueprint,
  verification?: BlueprintVerification | null
): BlueprintQualityReport {
  const issues: string[] = [];

  if (verification && verification.passed === false) {
    issues.push(
      `Self-verification failed (${verification.checkMethod || "check did not pass"}) — re-solve and verify every sign.`
    );
  }

  if (blueprint.steps.length < 3) {
    issues.push(
      `Only ${blueprint.steps.length} step(s) generated — break into at least 3 explicit micro-steps (problem setup, operation, boxed answer).`
    );
  }

  const lastStep = blueprint.steps[blueprint.steps.length - 1];
  const hasBoxedFinal =
    lastStep?.blocks.some(
      (b) =>
        b.type === "answer" ||
        ((b.type === "fraction" || b.type === "matrix") && b.boxed)
    ) ?? false;
  if (!hasBoxedFinal) {
    issues.push("Final step is missing a red-boxed final answer block.");
  }

  for (const step of blueprint.steps) {
    for (const block of step.blocks) {
      const texts: string[] = [];
      if (
        block.type === "equation" ||
        block.type === "note" ||
        block.type === "answer"
      ) {
        texts.push(block.text);
      } else if (block.type === "fraction") {
        texts.push(block.numerator, block.denominator);
      }

      for (const t of texts) {
        if (/\\(?:frac|sqrt|text|mathrm|textbf|left|right)\b|\$\$/.test(t)) {
          issues.push(`Raw LaTeX leaked into chalk text: "${t.slice(0, 40)}"`);
          break;
        }
      }

      if (
        (block.type === "equation" || block.type === "answer") &&
        block.text.length > 76
      ) {
        issues.push(
          `Step ${step.stepNumber} chalk line is too long (${block.text.length} chars) — keep chalk concise and put prose in narrationGuide.`
        );
      }

      // Catch fraction blocks that prematurely chain the final evaluated result in suffix (e.g. "(0^2 - 5)/2 = -5/2")
      // Allow indeterminate form checks like "= 0/0" or "= ∞/∞".
      if (
        block.type === "fraction" &&
        step.stepNumber < blueprint.steps.length &&
        block.suffix &&
        /^\s*=/.test(block.suffix) &&
        !/0\s*\/\s*0|∞\s*\/\s*∞/i.test(block.suffix)
      ) {
        issues.push(
          `Step ${step.stepNumber} puts "${block.suffix}" on the same fraction line — put the evaluated result in the next step instead.`
        );
      }

      // Catch joined multi-operation equations (e.g. "f'(x) = 3(2)x + 5 = 6x + 5" or "y - 5 = 10(x - 2) → y = 10x - 15")
      if (block.type === "equation" && block.col !== "header") {
        const equalsCount = (block.text.match(/(?<![<>!])=(?![=])/g) ?? []).length;
        const hasChainedArrow =
          /→|=>/.test(block.text) && !/\blim\b|x\s*→/i.test(block.text);
        if (equalsCount >= 2 || hasChainedArrow) {
          issues.push(
            `Step ${step.stepNumber} chains multiple operations on one line ("${block.text.slice(0, 48)}") — split into separate sequential steps (1 operation per step).`
          );
        }
      }
    }
  }

  return {
    ok: issues.length === 0,
    issues,
  };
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
        case "fraction":
          return `${b.prefix ? `${b.prefix} ` : ""}(${b.numerator})/(${b.denominator})${b.suffix ? ` ${b.suffix}` : ""}`;
        case "arrow":
          return "↓";
        case "answer":
          return `[Final Answer: ${b.text}]`;
        case "graph": {
          const curveStr = (b.curves ?? []).map((c) => c.label || c.expr).join(", ") || "coordinate plane";
          const shadeStr = b.shade ? `, shaded [${b.shade.from}, ${b.shade.to}]` : "";
          const asymStr = b.asymptotes?.length
            ? `, asymptotes ${b.asymptotes.map((a) => `${a.axis}=${a.value}`).join(", ")}`
            : "";
          return `[Graph: ${curveStr}${shadeStr}${asymStr}]`;
        }
        case "triangle":
          return `[${b.kind} triangle: ${[b.sideA, b.sideB, b.sideC, b.angleLabel]
            .filter(Boolean)
            .join(", ")}]`;
        case "numberLine":
          return `[Number line ${b.min ?? -5}..${b.max ?? 5}${b.label ? `: ${b.label}` : ""}]`;
        case "table":
          return `[Table${b.title ? ` "${b.title}"` : ""}: ${b.headers.join(" | ")} (${b.rows.length} rows)]`;
        case "circle":
          return `[Circle${b.showAxes ? " (unit circle)" : ""}${b.radiusLabel ? ` ${b.radiusLabel}` : ""}${b.angleLabel ? ` angle ${b.angleLabel}` : ""}]`;
        case "matrix":
          return `[${b.brackets === "det" ? "Determinant" : "Matrix"} ${b.prefix ?? ""} ${b.rows.length}x${b.rows[0]?.length ?? 0}${b.suffix ? ` ${b.suffix}` : ""}]`;
      }
    })
    .join(" ; ");
}
