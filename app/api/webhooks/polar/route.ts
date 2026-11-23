import { NextResponse } from "next/server";
import { webhooks } from "@polar-sh/sdk/2026-10";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function extractUserLookup(data: Record<string, unknown>): {
  userId?: string;
  email?: string;
  customerId?: string;
} {
  const customer =
    data.customer && typeof data.customer === "object"
      ? (data.customer as Record<string, unknown>)
      : null;
  const metadata =
    data.metadata && typeof data.metadata === "object"
      ? (data.metadata as Record<string, unknown>)
      : null;

  const userId =
    (typeof customer?.external_id === "string" && customer.external_id) ||
    (typeof metadata?.user_id === "string" && metadata.user_id) ||
    undefined;

  const email =
    (typeof customer?.email === "string" && customer.email) || undefined;

  const customerId =
    (typeof data.customer_id === "string" && data.customer_id) ||
    (typeof customer?.id === "string" && customer.id) ||
    undefined;

  return { userId, email, customerId };
}

async function setProfilePlan(
  plan: "free" | "pro",
  lookup: { userId?: string; email?: string; customerId?: string }
): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) return;

  const updatePayload = {
    plan,
    billing_provider: "polar" as const,
    ...(lookup.customerId ? { billing_customer_id: lookup.customerId } : {}),
    updated_at: new Date().toISOString(),
  };

  if (lookup.userId) {
    await admin.from("profiles").update(updatePayload).eq("id", lookup.userId);
    return;
  }

  if (lookup.customerId) {
    const { data } = await admin
      .from("profiles")
      .update(updatePayload)
      .eq("billing_customer_id", lookup.customerId)
      .select("id");
    if (data && data.length > 0) return;
  }

  if (lookup.email) {
    await admin
      .from("profiles")
      .update(updatePayload)
      .eq("email", lookup.email);
  }
}

export async function POST(request: Request) {
  const webhookSecret = process.env.POLAR_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "POLAR_WEBHOOK_SECRET is not configured." },
      { status: 500 }
    );
  }

  try {
    const rawBody = await request.text();
    const event = await webhooks.validateEvent(
      rawBody,
      {
        "webhook-id": request.headers.get("webhook-id") ?? "",
        "webhook-timestamp": request.headers.get("webhook-timestamp") ?? "",
        "webhook-signature": request.headers.get("webhook-signature") ?? "",
      },
      webhookSecret
    );

    const payload = event.data as unknown as Record<string, unknown>;
    const lookup = extractUserLookup(payload);

    if (event.type === "subscription.active" || event.type === "order.paid") {
      await setProfilePlan("pro", lookup);
    } else if (event.type === "subscription.revoked") {
      await setProfilePlan("free", lookup);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    if (error instanceof webhooks.PolarWebhookVerificationError) {
      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 403 }
      );
    }
    if (error instanceof webhooks.PolarWebhookError) {
      return NextResponse.json(
        { error: "Invalid webhook payload" },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Webhook handler error" },
      { status: 500 }
    );
  }
}
