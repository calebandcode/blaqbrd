import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PLAN_LIMIT_SECONDS } from "@/lib/blackboard/cloudSync";
import { consumeGuestIpRateLimit } from "@/lib/rateLimit";

export const LIVE_MODEL = "gemini-3.8-live";
const GUEST_DAILY_SESSION_LIMIT = 2;

export async function POST(request: Request) {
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

    // Check authenticated Supabase user & monthly plan quota (guests get a limited 5-min trial)
    let isGuest = true;
    let remainingSeconds: number = PLAN_LIMIT_SECONDS.guest;

    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        isGuest = false;
        const { data: profile } = await supabase
          .from("profiles")
          .select("plan, monthly_live_seconds_used, usage_reset_at")
          .eq("id", user.id)
          .maybeSingle();

        if (profile) {
          const plan: "free" | "pro" =
            profile.plan === "pro" ? "pro" : "free";
          const limit = PLAN_LIMIT_SECONDS[plan];
          const resetAt = profile.usage_reset_at
            ? new Date(profile.usage_reset_at).getTime()
            : 0;
          const used =
            resetAt && Date.now() >= resetAt
              ? 0
              : Number(profile.monthly_live_seconds_used ?? 0);
          remainingSeconds = Math.max(0, limit - used);

          if (remainingSeconds <= 0) {
            return NextResponse.json(
              {
                error:
                  plan === "free"
                    ? "You've used your 15 free live tutor minutes this month. Upgrade to Pro ($19/mo) for 200 min/month."
                    : "You've reached your monthly Pro live tutor limit (200 min/month).",
                code: "QUOTA_EXCEEDED",
              },
              { status: 402 }
            );
          }
        } else {
          remainingSeconds = PLAN_LIMIT_SECONDS.free;
        }
      }
    }

    // Enforce daily per-IP cap for unauthenticated guests to protect Gemini API costs
    if (isGuest) {
      const allowed = await consumeGuestIpRateLimit(
        request.headers,
        "live-token",
        GUEST_DAILY_SESSION_LIMIT
      );
      if (!allowed) {
        return NextResponse.json(
          {
            error:
              "You've used your 2 free guest sessions for today. Sign up free for 15 live minutes every month!",
            code: "GUEST_LIMIT_EXCEEDED",
          },
          { status: 429 }
        );
      }
    }

    const client = new GoogleGenAI({
      apiKey,
      apiVersion: "v1alpha",
    });

    // Cap ephemeral token lifetime to remaining quota (guest: 6 min max, signed-in: up to 30 min)
    const tokenWindowMs = isGuest
      ? 6 * 60 * 1000
      : Math.min(30 * 60 * 1000, Math.max(2 * 60 * 1000, (remainingSeconds + 60) * 1000));
    const expireTime = new Date(Date.now() + tokenWindowMs).toISOString();
    const newSessionExpireTime = new Date(
      Date.now() + 2 * 60 * 1000
    ).toISOString();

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
      isGuest,
      remainingSeconds,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Unexpected error creating Live API token.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
