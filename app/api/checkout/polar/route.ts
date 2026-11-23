import { NextResponse } from "next/server";
import { createPolar } from "@polar-sh/sdk/2026-10";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const accessToken = process.env.POLAR_ACCESS_TOKEN?.trim();
    const productId = process.env.POLAR_PRO_PRODUCT_ID?.trim();
    const environment =
      process.env.POLAR_SERVER?.trim().toLowerCase() === "production"
        ? "production"
        : "sandbox";

    if (!accessToken || !productId) {
      return NextResponse.json(
        {
          error:
            "Polar billing is not configured yet (missing POLAR_ACCESS_TOKEN or POLAR_PRO_PRODUCT_ID).",
        },
        { status: 500 }
      );
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase auth is not configured." },
        { status: 500 }
      );
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in before upgrading to Pro." },
        { status: 401 }
      );
    }

    const origin = new URL(request.url).origin;
    const polar = createPolar({
      accessToken,
      environment,
    });

    const checkout = await polar.checkouts.create({
      products: [productId],
      external_customer_id: user.id,
      customer_email: user.email ?? undefined,
      success_url: `${origin}/?checkout=success`,
      metadata: {
        user_id: user.id,
      },
    });

    return NextResponse.json({ url: checkout.url });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Could not start Polar checkout session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
