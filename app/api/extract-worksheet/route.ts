import { NextRequest, NextResponse } from "next/server";
import { WorksheetNotebook } from "@/lib/blackboard/notebooks";

const EXTRACT_PROMPT = `You are a math teacher organizing a student's uploaded worksheet (PDF or photo) into a structured study notebook.
Extract EVERY distinct math problem or exercise from the document cleanly and accurately.

Return ONLY a valid JSON object matching this exact schema:
{
  "title": "Short descriptive worksheet title (3-6 words, e.g. Quadratic Equations Practice)",
  "problems": [
    {
      "number": "1",
      "statement": "Clean, complete math problem statement (use ^ for exponents like x^2, unicode √, ±, ≤, ≥, π; no LaTeX backslashes)"
    }
  ]
}

RULES:
- Preserve original problem numbering ("1", "2", "3a", etc.) when visible.
- Keep each statement self-contained so a tutor can teach it directly (e.g. "Solve 2x + 5 = 17" or "Find the derivative of f(x) = 3x^2 - 4x").
- Extract up to 25 problems. If there is only 1 problem in the image/PDF, return a 1-item array.`;

const ALLOWED_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      fileBase64?: string;
      mimeType?: string;
      fileName?: string;
    };

    if (!body.fileBase64 || !body.mimeType) {
      return NextResponse.json(
        { error: "Missing worksheet file data." },
        { status: 400 }
      );
    }

    const mimeType = ALLOWED_MIMES.has(body.mimeType)
      ? body.mimeType
      : "image/jpeg";

    const apiKey =
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "GOOGLE_GENERATIVE_AI_API_KEY is not set in .env.local. Add it to extract worksheets into notebooks.",
        },
        { status: 401 }
      );
    }

    const cleanBase64 = body.fileBase64.replace(/^data:[^;]+;base64,/, "");

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const response = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: EXTRACT_PROMPT },
              {
                inlineData: {
                  mimeType,
                  data: cleanBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.15,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return NextResponse.json(
        {
          error: `Gemini extraction error (${response.status}): ${errText.slice(0, 200)}`,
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
        { error: "Could not read any problems from this worksheet." },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as {
      title?: string;
      problems?: Array<{ number?: string; statement?: string }>;
    };

    const rawProblems = Array.isArray(parsed.problems) ? parsed.problems : [];
    const problems = rawProblems
      .filter((p) => typeof p.statement === "string" && p.statement.trim())
      .slice(0, 25)
      .map((p, idx) => ({
        id: `prob-${Date.now()}-${idx}`,
        number:
          typeof p.number === "string" && p.number.trim()
            ? p.number.trim().slice(0, 12)
            : String(idx + 1),
        statement: p.statement!.trim().slice(0, 260),
        completed: false,
      }));

    if (problems.length === 0) {
      return NextResponse.json(
        { error: "No math problems were found in that file." },
        { status: 422 }
      );
    }

    const fallbackTitle = (body.fileName || "Math Worksheet")
      .replace(/\.[^/.]+$/, "")
      .slice(0, 48);

    const notebook: WorksheetNotebook = {
      id: `nb-${Date.now()}`,
      title:
        typeof parsed.title === "string" && parsed.title.trim()
          ? parsed.title.trim().slice(0, 60)
          : fallbackTitle,
      sourceName: body.fileName || "Worksheet",
      createdAt: Date.now(),
      problems,
    };

    return NextResponse.json({ notebook });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Unexpected error extracting worksheet.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
