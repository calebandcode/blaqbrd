import { NextRequest, NextResponse } from "next/server";
import {
  BlackboardLesson,
  InkColor,
  LayoutColumn,
  MathBlock,
} from "@/lib/blackboard/types";

const VALID_COLORS = new Set<InkColor>(["white", "red", "yellow", "cyan", "green"]);
const VALID_COLS = new Set<LayoutColumn>(["header", "center", "left", "right", "note"]);

const SYSTEM_PROMPT = `You are an expert Khan Academy / Organic Chemistry Tutor style math teacher writing on an infinite digital blackboard.
You do NOT output pixel coordinates — our Semantic Auto-Layout Engine computes every x, y, cancellation slash, and box automatically!

Return ONLY a valid JSON object matching this exact TypeScript schema:
{
  "title": "Short lesson title (3-6 words)",
  "problem": "The math problem restated cleanly",
  "topic": "Algebra | Quadratics | Calculus | Pre-Algebra | Geometry | etc.",
  "layout": "single" | "two-column",
  "steps": [
    {
      "id": "step-1",
      "title": "Short step label",
      "explanation": "1-2 concise sentences explaining this step as a friendly teacher.",
      "blocks": [
        // Available semantic blocks (choose "col": "header" | "center" | "left" | "right" | "note"):
        // 1. { "type": "equation", "col": "header", "text": "(2x + 3)(4x - 5) = 0", "color": "white" }
        //    Supports ^ for superscripts (e.g. "x^2", "x^{n-1}") and _ for subscripts (e.g. "x_1").
        //    Do NOT use LaTeX backslashes; use unicode √, ±, ×, ÷, ≤, ≥, ≠, π, ·.
        // 2. { "type": "note", "col": "note", "text": "d/dx [x^n] = n·x^{n-1}", "color": "cyan", "boxed": true }
        //    Side formula or factoring hint in cyan or yellow.
        // 3. { "type": "stackedCancel", "col": "left", "leftTerm": "2x", "topSign": "+", "topNum": "3", "rhs": "0", "botSign": "-", "botNum": "3" }
        //    Use whenever adding/subtracting a constant from both sides! Automatically aligns topNum & botNum, draws the red slash through both, and draws the divider line.
        // 4. { "type": "divide", "col": "left", "lhsNum": "4x", "lhsDen": "4", "rhsNum": "5", "rhsDen": "4", "cancel": "4" }
        //    Use when dividing both sides! Automatically draws both fractions and slashes through the matching factor in lhsNum & lhsDen.
        // 5. { "type": "arrow", "col": "center" }
        //    Short downward transition arrow between steps.
        // 6. { "type": "answer", "col": "left", "text": "x = -3/2", "boxColor": "red" }
        //    Final answer with a snug red hand-drawn box.
      ]
    }
  ]
}

RULES:
- Use "layout": "two-column" when a problem splits into two branches (like factoring quadratics or absolute value equations): put the original equation in "header", solve branch 1 top-to-bottom in "left", then solve branch 2 top-to-bottom in "right".
- Use "layout": "single" for linear equations, derivatives, integrals, or single-chain derivations (use "center" or "left", and "note" for side rules/hints).
- Keep steps strictly in logical top-to-bottom teaching order (3 to 6 steps).
- Double-check all arithmetic so the math solution is 100% accurate!`;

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

function sanitizeSign(s: unknown): "+" | "-" {
  return s === "-" ? "-" : "+";
}

function sanitizeBlock(raw: Record<string, unknown>): MathBlock | null {
  const col = sanitizeCol(raw.col);
  switch (raw.type) {
    case "equation":
      if (typeof raw.text !== "string" || !raw.text.trim()) return null;
      return {
        type: "equation",
        col,
        text: raw.text.slice(0, 90),
        color: sanitizeColor(raw.color, "white"),
        size:
          typeof raw.size === "number" && Number.isFinite(raw.size)
            ? Math.max(32, Math.min(68, raw.size))
            : undefined,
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
        topSign: sanitizeSign(raw.topSign),
        topNum: raw.topNum.slice(0, 16),
        rhs: raw.rhs.slice(0, 24),
        botSign: sanitizeSign(raw.botSign),
        botNum: raw.botNum.slice(0, 16),
        opColor: sanitizeColor(raw.opColor, "red"),
        slashColor: sanitizeColor(raw.slashColor, "red"),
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
        slashColor: sanitizeColor(raw.slashColor, "red"),
      };
    case "arrow":
      return {
        type: "arrow",
        col,
        color: sanitizeColor(raw.color, "white"),
      };
    case "answer":
      if (typeof raw.text !== "string" || !raw.text.trim()) return null;
      return {
        type: "answer",
        col,
        text: raw.text.slice(0, 80),
        boxColor: sanitizeColor(raw.boxColor, "red"),
      };
    default:
      return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      problem?: string;
      imageBase64?: string;
    };
    const problem = body.problem?.trim();
    if (!problem) {
      return NextResponse.json(
        { error: "Please enter a math problem." },
        { status: 400 }
      );
    }

    const apiKey =
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "GOOGLE_GENERATIVE_AI_API_KEY is not set in .env.local. Add it to generate custom lessons, or try one of the demo lessons!",
        },
        { status: 401 }
      );
    }

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const userParts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [
      {
        text: body.imageBase64
          ? `The student circled or annotated part of the current blackboard (see attached image) and asked: ${problem}. Address their circled question clearly step-by-step on the blackboard.`
          : `Teach this math problem step-by-step on the blackboard: ${problem}`,
      },
    ];

    if (body.imageBase64) {
      const cleanBase64 = body.imageBase64.replace(/^data:image\/\w+;base64,/, "");
      userParts.push({
        inlineData: {
          mimeType: "image/png",
          data: cleanBase64,
        },
      });
    }

    const response = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: "user",
            parts: userParts,
          },
        ],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return NextResponse.json(
        {
          error: `Gemini API error (${response.status}): ${errText.slice(0, 220)}`,
        },
        { status: response.status }
      );
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return NextResponse.json(
        { error: "Gemini returned an empty response." },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as {
      title?: string;
      problem?: string;
      topic?: string;
      layout?: "single" | "two-column";
      steps?: Array<{
        id?: string;
        title?: string;
        explanation?: string;
        blocks?: Array<Record<string, unknown>>;
      }>;
    };

    const sanitizedSteps = (parsed.steps ?? [])
      .map((step, idx) => {
        const blocks = (step.blocks ?? [])
          .map((b) => sanitizeBlock(b))
          .filter((b): b is MathBlock => b !== null);
        return {
          id: step.id || `step-${idx + 1}`,
          title: step.title || `Step ${idx + 1}`,
          explanation: step.explanation || "",
          blocks,
        };
      })
      .filter((s) => s.blocks.length > 0);

    if (sanitizedSteps.length === 0) {
      return NextResponse.json(
        {
          error:
            "AI did not generate valid blackboard steps. Please try rephrasing.",
        },
        { status: 502 }
      );
    }

    const lesson: BlackboardLesson = {
      id: `ai-${Date.now()}`,
      title: parsed.title || "AI Math Lesson",
      problem: parsed.problem || problem,
      topic: parsed.topic || "Mathematics",
      layout: parsed.layout === "two-column" ? "two-column" : "single",
      steps: sanitizedSteps,
    };

    return NextResponse.json({ lesson });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unexpected error generating lesson.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
