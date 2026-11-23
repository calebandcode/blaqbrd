import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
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

    // Primary path: atomic security-definer RPC
    const { data, error } = await supabase.rpc("increment_live_usage", {
      seconds_delta: seconds,
    });

    const rpcRow = Array.isArray(data) ? data[0] : data;
    if (!error && rpcRow && rpcRow.id) {
      const plan: "free" | "pro" = rpcRow.plan === "pro" ? "pro" : "free";
      return NextResponse.json({
        ok: true,
        plan,
        monthlyLiveSecondsUsed: Number(rpcRow.monthly_live_seconds_used ?? 0),
        monthlyLimitSeconds: PLAN_LIMIT_SECONDS[plan],
      });
    }

    if (error) {
      console.error("[/api/usage] RPC increment_live_usage failed:", error.message);
    }

    // Fallback: if profile row didn't exist yet (e.g. user signed up before schema.sql ran),
    // create/update it safely with the server-only admin client.
    const admin = createSupabaseAdminClient();
    if (!admin) {
      console.error(
        "[/api/usage] Admin client unavailable — check SUPABASE_SERVICE_ROLE_KEY in .env.local and restart dev server."
      );
      return NextResponse.json({ ok: false, error: "Admin client unavailable" }, { status: 200 });
    }

    const { data: existing } = await admin
      .from("profiles")
      .select("plan, monthly_live_seconds_used, usage_reset_at")
      .eq("id", user.id)
      .maybeSingle();

    const plan: "free" | "pro" = existing?.plan === "pro" ? "pro" : "free";
    const resetAt = existing?.usage_reset_at
      ? new Date(existing.usage_reset_at).getTime()
      : 0;
    const isExpired = resetAt > 0 && Date.now() >= resetAt;
    const prevUsed = isExpired
      ? 0
      : Number(existing?.monthly_live_seconds_used ?? 0);
    const nextUsed = prevUsed + seconds;

    const nextReset = new Date();
    nextReset.setMonth(nextReset.getMonth() + 1, 1);
    nextReset.setHours(0, 0, 0, 0);

    const { error: upsertErr } = await admin.from("profiles").upsert({
      id: user.id,
      email: user.email ?? null,
      plan,
      monthly_live_seconds_used: nextUsed,
      ...(isExpired || !existing
        ? { usage_reset_at: nextReset.toISOString() }
        : {}),
      updated_at: new Date().toISOString(),
    });

    if (upsertErr) {
      console.error("[/api/usage] Profile upsert failed:", upsertErr.message);
      return NextResponse.json({ ok: false, error: upsertErr.message }, { status: 200 });
    }

    return NextResponse.json({
      ok: true,
      plan,
      monthlyLiveSecondsUsed: nextUsed,
      monthlyLimitSeconds: PLAN_LIMIT_SECONDS[plan],
    });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
