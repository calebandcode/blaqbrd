import { createHash } from "crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const memoryFallback = new Map<string, { day: string; count: number }>();

function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function hashIp(ip: string): string {
  const salt =
    process.env.RATE_LIMIT_SALT?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.slice(0, 16) ||
    "blaqbrd-guest-rl";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

function consumeInMemory(ipHash: string, bucket: string, limit: number): boolean {
  const day = new Date().toISOString().slice(0, 10);
  const key = `${ipHash}:${bucket}`;
  const existing = memoryFallback.get(key);
  if (!existing || existing.day !== day) {
    memoryFallback.set(key, { day, count: 1 });
    return true;
  }
  if (existing.count >= limit) return false;
  existing.count += 1;
  return true;
}

/**
 * Atomically enforces a daily per-IP rate limit for unauthenticated guests.
 * Uses Supabase Postgres RPC (`consume_guest_rate_limit`) across serverless instances,
 * with an automatic in-memory fallback if the migration hasn't been applied yet.
 */
export async function consumeGuestIpRateLimit(
  headers: Headers,
  bucket: "live-token" | "plan-lesson",
  dailyLimit: number
): Promise<boolean> {
  const ip = getClientIp(headers);
  // Never block local development loopback while testing
  if (ip === "127.0.0.1" || ip === "::1") {
    return true;
  }

  const ipHash = hashIp(ip);
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return consumeInMemory(ipHash, bucket, dailyLimit);
  }

  try {
    const { data, error } = await admin.rpc("consume_guest_rate_limit", {
      p_ip_hash: ipHash,
      p_bucket: bucket,
      p_limit: dailyLimit,
    });
    if (error || typeof data !== "boolean") {
      return consumeInMemory(ipHash, bucket, dailyLimit);
    }
    return data;
  } catch {
    return consumeInMemory(ipHash, bucket, dailyLimit);
  }
}
