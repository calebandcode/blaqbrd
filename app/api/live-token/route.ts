import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const LIVE_MODEL = "gemini-3.8-live";

export async function POST() {
  try {
    const apiKey =
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "GOOGLE_GENERATIVE_AI_API_KEY is not set in .env.local. Add it to start a Live AI tutoring session.",
        },
        { status: 401 }
      );
    }

    const client = new GoogleGenAI({
      apiKey,
      apiVersion: "v1alpha",
    });

    const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(Date.now() + 2 * 60 * 1000).toISOString();

    const token = await client.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
      },
    });

    if (!token.name) {
      return NextResponse.json(
        { error: "Failed to mint ephemeral Live API token." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      token: token.name,
      model: LIVE_MODEL,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Unexpected error creating Live API token.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
