import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import {
  VerifiedLessonBlueprint,
  VerifiedLessonStep,
  sanitizeMathBlock,
} from "@/lib/blackboard/blueprint";
import { formatGoldStandardTemplatesForPrompt } from "@/lib/blackboard/lessonTemplates";
import { TutorPersonaId, getPersonaInstruction } from "@/lib/blackboard/tutorPrefs";
import { MathBlock } from "@/lib/blackboard/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { consumeGuestIpRateLimit } from "@/lib/rateLimit";

const BLUEPRINT_SYSTEM_PROMPT = `You are a master math educator preparing a 100% math-verified, step-by-step blackboard blueprint for a live voice tutor.
Before emitting JSON, carefully solve and verify every calculation, sign, and final answer so there are ZERO math errors and ZERO skipped steps.

Return ONLY a valid JSON object matching this exact schema:
{
  "title": "Short lesson title (3-6 words)",
  "layout": "single" | "two-column",
  "steps": [
    {
      "stepNumber": 1,
      "label": "Short step label (3-6 words, e.g. 'Write Pythagorean theorem')",
      "narrationGuide": "Thorough, natural teacher explanation for this step: brief (1-2 sentences) for simple setup steps, or as detailed as needed for rich calculations (walking through every entry, number, sign, and WHY each operation works).",
      "blocks": [
        // 1 to 2 semantic MathBlocks per step (never dump the whole solution into one step!):
        // 1. { "type": "equation", "col": "header" | "center" | "left" | "right", "text": "3^2 + 4^2 = c^2", "color": "white" }
        // 2. { "type": "note", "col": "note", "text": "a^2 + b^2 = c^2", "color": "cyan" | "yellow", "boxed": true }
        // 3. { "type": "stackedCancel", "col": "center" | "left" | "right", "leftTerm": "2x", "topSign": "+", "topNum": "3", "rhs": "11", "botSign": "-", "botNum": "3" }
        // 4. { "type": "divide", "col": "center" | "left" | "right", "lhsNum": "2x", "lhsDen": "2", "rhsNum": "8", "rhsDen": "2", "cancel": "2" }
        // 5. { "type": "fraction", "col": "center" | "left" | "right", "prefix": "x =", "numerator": "-b ± √(b^2 - 4ac)", "denominator": "2a", "suffix": "", "boxed": false }
        // 6. { "type": "arrow", "col": "center" | "left" | "right" }
        // 7. { "type": "answer", "col": "center" | "left" | "right", "text": "x = 4", "boxColor": "red" }
        // 8. { "type": "graph", "col": "center", "xMin": -5, "xMax": 5, "yMin": -5, "yMax": 5, "curves": [{ "expr": "x^2 - 4", "color": "cyan", "label": "y = x^2 - 4" }], "points": [{ "x": 2, "y": 0, "label": "(2,0)", "color": "red" }], "shade": { "expr": "x^2", "from": 0, "to": 2, "color": "green" }, "asymptotes": [{ "axis": "x", "value": 2, "label": "x = 2", "color": "yellow" }] }
        // 9. { "type": "triangle", "col": "center", "kind": "right" | "equilateral" | "isosceles", "sideA": "a = 3", "sideB": "b = 4", "sideC": "c = ?", "angleLabel": "θ", "color": "cyan" }
        // 10. { "type": "numberLine", "col": "center", "min": -5, "max": 5, "points": [{ "value": -2, "style": "closed", "color": "red" }, { "value": 3, "style": "open", "color": "red" }], "intervals": [{ "from": -2, "to": 3, "color": "cyan" }], "label": "-2 ≤ x < 3" }
        // 11. { "type": "table", "col": "center", "title": "Value table", "headers": ["x", "f(x)"], "rows": [["-2", "4"], ["0", "0"], ["2", "4"]], "headerColor": "cyan" }
        // 12. { "type": "circle", "col": "center", "showAxes": true, "radiusLabel": "r = 1", "angleDeg": 60, "angleLabel": "60°", "points": [{ "angleDeg": 60, "label": "(1/2, √3/2)", "color": "yellow" }], "color": "cyan" }
        // 13. { "type": "matrix", "col": "center", "prefix": "det(A) =", "brackets": "det" | "square", "rows": [["2", "3"], ["1", "4"]], "suffix": "= 5", "boxed": false, "boxColor": "red" }
      ]
    }
  ]
}

STRICT PEDAGOGICAL & FORMATTING RULES:
1. ALWAYS Write the Problem First (Step 1): Step 1 MUST ALWAYS write ONLY the original problem, equation, integral, or matrix cleanly at the top of the board (col="header", using type="equation", "fraction", or "matrix"), plus at most one optional side formula/diagram! NEVER put the first factoring, substitution, or solving step into Step 1 — factoring/solving always begins in Step 2. (For conceptual requests like "Teach me SOHCAHTOA", Step 1 writes the topic heading/worked-example setup cleanly at the top.)
2. STRICT 2-Block Step Cap & CHALK = SHORT MATH (NO Prose Paragraphs!): Break every lesson into 4 to 10 crisp, logical micro-steps with **1 to 2 blocks MAX per step** (NEVER put 3+ blocks in a single step!).
   - Keep EVERY chalk block ("equation", "note", "answer") short and scannable (**under ~45 characters** of clean math/symbols like "PX = XQ → X midpoint of PQ", "XY ∥ QR → Y midpoint of PR", "Area(XYZQ) = 2", "Ratio = 2 : 1").
   - NEVER write long English sentences or multi-clause paragraphs onto the blackboard — put all full theorem explanations and reasoning in narrationGuide (which the teacher speaks aloud!).
   - NEVER output jokes, self-corrections, or scratchpad comments ("just kidding", "not this one", "actually", "...") on the board! Do ALL verification privately in your thinking before emitting clean final JSON.
3. Split the Board — Main Flow (Left, White) vs. Scratchpad (Right, Cyan/Yellow):
   - Left/Main column (col="center" in single layout): ONLY the clean sequential main derivation in big white chalk (type="equation", "fraction", "matrix", etc.). NEVER build a whole lesson out of "note" blocks — even for geometry or word problems, put the main equations/deductions in white "equation" blocks and always finish with a red-boxed "answer"!
   - Right Scratchpad (col="note", cyan or yellow chalk): ONLY short formulas, theorem tags (e.g. "Midpoint Theorem"), u-substitutions (e.g. "u = 2x, du = 2 dx"), 2×2 sub-determinants, GCF/factoring pair checks (e.g. "GCF = 4", "× → +6, + → -5"), and coefficient lists ("a = 2, b = -5, c = -3"). Use boxed=true for key formulas and boxed=false for quick scratch checks.
4. Explicit Substitutions & ZERO Hand-Waving: Never do mental arithmetic and NEVER skip the middle calculation with phrases like "after simplifying, we get the final answer"! Always show the explicit substitution line FIRST (e.g. "3^2 + 4^2 = c^2"), then the evaluated/combined line ("9 + 16 = c^2"), then the simplified line ("25 = c^2"), then the inverse operation line ("c = √25"), then the final answer ("c = 5"). Every number in the final answer MUST visibly follow from the previous line on the board.
5. Rich Visual Math Vocabulary:
   - Use "fraction" for stacked fractions (Quadratic Formula, rational expressions, trig ratios like sin(θ) = Opposite / Hypotenuse, derivatives/integrals with fractions) instead of ugly flat inline slashes!
   - Use "stackedCancel" whenever adding/subtracting a constant from both sides, and "divide" (with "cancel") whenever dividing both sides.
   - Use "numberLine" for inequalities, intervals, absolute value inequalities, and sign charts.
   - Use "table" for x/y function value tables, probability tables, or derivative sign charts.
   - Use "triangle" for right/geometry triangles and "circle" for unit-circle trig or circle geometry (radius/diameter/angle).
   - Use "matrix" for matrices, systems of equations, and determinants. When a problem gives TWO matrices (e.g. A and B), put them as TWO separate "matrix" blocks in Step 1 (one with prefix "A =" and one with prefix "B =") rather than squeezing both into one text string.
   - Use "graph" when plotting functions helps intuition — include "shade" for definite integrals (area under a curve) and "asymptotes" for rational/log/trig functions.
6. Layout: Use "two-column" when a problem splits into two branches (e.g. factored quadratics, absolute value equations): original equation in col="header", branch 1 in col="left", branch 2 in col="right". Use "single" for linear equations, calculus, trig, or single-chain derivations (col="center" or "left", side formulas/scratch checks in col="note").
7. Final Step (NO Duplicate Final Line!): Always finish final results with a red box — use "type": "answer" (boxColor="red"), OR if a final answer is a stacked "fraction" or a "matrix" (like final AB = [...] and final BA = [...]), set "boxed": true and "boxColor": "red"! NEVER write the exact same final simplified expression as an unboxed block right before a boxed answer. For two-part or two-column problems, box EACH final answer in red!
8. Thorough, Adaptive Teacher Narration: Write each step's narrationGuide like Sal Khan or The Organic Chemistry Tutor speaking directly to a student. Keep simple setup steps crisp (1-2 sentences), and give dense steps (like multiplying matrix rows by columns, substituting into the quadratic formula, or integrating term-by-term) a complete number-by-number spoken walkthrough explaining every entry, sign, and WHY it works — never hand-wave or cut an explanation short!
9. Math Text Syntax: Use ^ for superscripts (e.g. "x^2", "x^{n-1}"), _ for subscripts (e.g. "x_1"), and unicode symbols (√, ±, ×, ÷, ≤, ≥, ≠, π, ·, θ, °). NEVER write "sqrt(...)", "frac(...)", LaTeX backslashes (\\frac, \\sqrt, \\pm), or inline "[[a,b],[c,d]]" inside equation/note text — ALWAYS use the "fraction" block for stacked fractions, unicode "√" for square roots, and the "matrix" block (with brackets="square" for matrices like A = [...] and brackets="det" for determinants) for matrices!
10. Concept Requests: If the student asks to learn a concept (e.g. "Teach me SOHCAHTOA" or "Explain derivatives"), include the visual diagram/formula AND one concrete worked example all the way to the boxed final answer.${formatGoldStandardTemplatesForPrompt()}`;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      prompt?: string;
      imageBase64?: string;
      persona?: TutorPersonaId;
    };

    const prompt = body.prompt?.trim() ?? "";
    const imageBase64 = body.imageBase64?.trim() ?? "";
    if (!prompt && !imageBase64) {
      return NextResponse.json({ blueprint: null });
    }

    const apiKey =
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json({ blueprint: null });
    }

    // Protect /api/plan-lesson from unauthenticated bot abuse
    const supabase = await createSupabaseServerClient();
    const user = supabase ? (await supabase.auth.getUser()).data.user : null;
    if (!user) {
      const allowed = await consumeGuestIpRateLimit(req.headers, "plan-lesson", 25);
      if (!allowed) {
        return NextResponse.json({ blueprint: null, fallbackReason: "rate_limit" });
      }
    }

    const ai = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (imageBase64) {
      const mimeMatch = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
      const mimeType = mimeMatch?.[1] ?? "image/jpeg";
      const cleanData = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
      parts.push({
        inlineData: {
          mimeType,
          data: cleanData,
        },
      });
    }

    const userText = imageBase64
      ? prompt
        ? `Read the math problem in the attached image and create a verified step-by-step blackboard blueprint addressing: ${prompt}`
        : "Read the math problem in the attached image and create a complete, verified step-by-step blackboard blueprint to solve it."
      : `Create a complete, verified step-by-step blackboard blueprint for: ${prompt}`;

    parts.push({ text: userText });

    const personaNote = body.persona
      ? `\n\nTEACHING STYLE PREFERENCE:\n${getPersonaInstruction(body.persona)}`
      : "";

    // Try gemini-3.8-flash first (low thinking for text, medium for photos).
    // If 3.8-flash hits a transient 503/429 demand spike or error, automatically fall back
    // to gemini-2.5-flash (text) or gemini-2.5-pro (photo) so we still deliver a Verified Blueprint.
    type PlannerAttempt = {
      model: string;
      timeoutMs: number;
      thinkingConfig: { thinkingLevel: ThinkingLevel } | { thinkingBudget: number };
    };
    const attempts: PlannerAttempt[] = [
      {
        model: "gemini-3.8-flash",
        timeoutMs: imageBase64 ? 22_000 : 12_000,
        thinkingConfig: {
          thinkingLevel: imageBase64 ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
        },
      },
      {
        model: imageBase64 ? "gemini-2.5-pro" : "gemini-2.5-flash",
        timeoutMs: imageBase64 ? 22_000 : 14_000,
        thinkingConfig: {
          thinkingBudget: imageBase64 ? 2048 : 768,
        },
      },
    ];

    let rawText = "";
    let lastErrorDetail = "";
    let timedOut = false;

    for (const attempt of attempts) {
      const timeoutPromise = new Promise<"TIMEOUT">((resolve) => {
        setTimeout(() => resolve("TIMEOUT"), attempt.timeoutMs);
      });
      try {
        const generatePromise = ai.models.generateContent({
          model: attempt.model,
          contents: [{ role: "user", parts }],
          config: {
            systemInstruction: `${BLUEPRINT_SYSTEM_PROMPT}${personaNote}`,
            responseMimeType: "application/json",
            temperature: 0.2,
            thinkingConfig: attempt.thinkingConfig,
          },
        });
        const result = await Promise.race([generatePromise, timeoutPromise]);
        if (result === "TIMEOUT") {
          timedOut = true;
          console.warn(`[plan-lesson] ${attempt.model} timed out after ${attempt.timeoutMs}ms, trying fallback...`);
          continue;
        }
        const text = result.text?.trim() ?? "";
        if (text) {
          rawText = text;
          break;
        }
      } catch (attemptErr) {
        lastErrorDetail =
          attemptErr instanceof Error
            ? attemptErr.message.slice(0, 160)
            : String(attemptErr).slice(0, 160);
        console.warn(`[plan-lesson] ${attempt.model} failed (${lastErrorDetail}), trying fallback...`);
      }
    }

    if (!rawText) {
      return NextResponse.json({
        blueprint: null,
        fallbackReason: lastErrorDetail ? "error" : timedOut ? "timeout" : "empty",
        ...(lastErrorDetail ? { fallbackDetail: lastErrorDetail } : {}),
      });
    }

    // Strip markdown code fences if the model wrapped JSON, and tolerate stray unescaped LaTeX backslashes
    const cleanedJson = rawText
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const firstBrace = cleanedJson.indexOf("{");
    const lastBrace = cleanedJson.lastIndexOf("}");
    const jsonSlice =
      firstBrace >= 0 && lastBrace > firstBrace
        ? cleanedJson.slice(firstBrace, lastBrace + 1)
        : cleanedJson;

    type RawBlueprintPayload = {
      title?: string;
      layout?: "single" | "two-column";
      steps?: Array<{
        stepNumber?: number;
        label?: string;
        narrationGuide?: string;
        blocks?: Array<Record<string, unknown>>;
      }>;
    };

    let parsed: RawBlueprintPayload;
    try {
      parsed = JSON.parse(jsonSlice) as RawBlueprintPayload;
    } catch {
      // Repair common unescaped single backslashes (e.g. \frac, \sqrt, \cdot) inside JSON strings
      const repaired = jsonSlice.replace(/\\(?!["\\/bfnrtu])/g, "\\\\");
      parsed = JSON.parse(repaired) as RawBlueprintPayload;
    }

    const sanitizedSteps: VerifiedLessonStep[] = [];
    for (const rawStep of parsed.steps ?? []) {
      // Split any equation block that accidentally joins multiple lines via \quad, \qquad, or \\
      // so they stack cleanly vertically instead of overflowing horizontally off-screen.
      const expandedRawBlocks: Array<Record<string, unknown>> = [];
      for (const b of rawStep.blocks ?? []) {
        if (b && b.type === "equation" && typeof b.text === "string" && /\\q?quad\b|\\\\|\n/.test(b.text)) {
          const parts = b.text
            .split(/\\q?quad\b|\\\\|\n/)
            .map((p) => p.trim())
            .filter(Boolean);
          for (const part of parts) {
            expandedRawBlocks.push({ ...b, text: part });
          }
        } else {
          expandedRawBlocks.push(b);
        }
      }
      // Enforce max 2 blocks per step so long problems never dump 8-line walls of text in one step
      const blocks = expandedRawBlocks
        .map((b) => sanitizeMathBlock(b))
        .filter((b): b is MathBlock => b !== null)
        .slice(0, 2);
      if (blocks.length === 0) continue;

      const stepNumber = sanitizedSteps.length + 1;
      sanitizedSteps.push({
        stepNumber,
        label:
          typeof rawStep.label === "string" && rawStep.label.trim()
            ? rawStep.label.trim().slice(0, 72)
            : `Step ${stepNumber}`,
        narrationGuide:
          typeof rawStep.narrationGuide === "string" && rawStep.narrationGuide.trim()
            ? rawStep.narrationGuide.trim().slice(0, 1200)
            : `Explain Step ${stepNumber} clearly.`,
        blocks,
      });
      if (sanitizedSteps.length >= 10) break;
    }

    if (sanitizedSteps.length === 0) {
      return NextResponse.json({ blueprint: null, fallbackReason: "empty" });
    }

    // Deterministic guard: never repeat ANY exact final answer as a plain equation right before the red box(es)
    if (sanitizedSteps.length >= 2) {
      const lastStep = sanitizedSteps[sanitizedSteps.length - 1];
      const prevStep = sanitizedSteps[sanitizedSteps.length - 2];
      const norm = (s: string) => s.replace(/^[=\s]+/, "").replace(/\s+/g, "").toLowerCase();
      const finalAnswers = new Set(
        lastStep.blocks
          .filter((b): b is Extract<MathBlock, { type: "answer" }> => b.type === "answer")
          .map((b) => norm(b.text))
      );
      if (finalAnswers.size > 0) {
        prevStep.blocks = prevStep.blocks.filter(
          (b) => !(b.type === "equation" && finalAnswers.has(norm(b.text)))
        );
        if (prevStep.blocks.length === 0) {
          sanitizedSteps.splice(sanitizedSteps.length - 2, 1);
          sanitizedSteps.forEach((st, idx) => {
            st.stepNumber = idx + 1;
          });
        }
      }
    }

    const blueprint: VerifiedLessonBlueprint = {
      title:
        typeof parsed.title === "string" && parsed.title.trim()
          ? parsed.title.trim().slice(0, 64)
          : prompt.slice(0, 64) || "Math Lesson",
      layout: parsed.layout === "two-column" ? "two-column" : "single",
      steps: sanitizedSteps,
    };

    return NextResponse.json({ blueprint });
  } catch (err) {
    const detail = err instanceof Error ? err.message.slice(0, 160) : String(err).slice(0, 160);
    console.error("[plan-lesson] Blueprint generation error:", detail);
    // Graceful fallback: live tutor will seamlessly use on-the-fly draw_on_blackboard
    return NextResponse.json({
      blueprint: null,
      fallbackReason: "error",
      fallbackDetail: detail,
    });
  }
}
