import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PLAN_LIMIT_SECONDS } from "@/lib/blackboard/cloudSync";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      seconds?: unknown;
    };
    const rawSeconds = Number(body.seconds ?? 0);
    const seconds = Math.max(0, Math.min(1800, Math.round(rawSeconds)));
    if (seconds <= 0) {
      return NextResponse.json({ ok: true });
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ ok: true });
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ ok: true, isGuest: true });
    }

    const { data, error } = await supabase.rpc("increment_live_usage", {
      seconds_delta: seconds,
    });

    if (error || !data) {
      return NextResponse.json({ ok: false }, { status: 200 });
    }

    const plan: "free" | "pro" = data.plan === "pro" ? "pro" : "free";
    return NextResponse.json({
      ok: true,
      plan,
      monthlyLiveSecondsUsed: Number(data.monthly_live_seconds_used ?? 0),
      monthlyLimitSeconds: PLAN_LIMIT_SECONDS[plan],
    });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
