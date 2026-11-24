import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SavedLesson } from "@/lib/blackboard/savedLessons";

const SLUG_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function generateShareSlug(length = 8): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += SLUG_ALPHABET[bytes[i] % SLUG_ALPHABET.length];
  }
  return out;
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Cloud sharing is not configured." },
        { status: 503 }
      );
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sign in to share lessons." },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      lesson?: SavedLesson;
      lessonId?: string;
    };

    const lessonId = body.lesson?.id || body.lessonId;
    if (!lessonId || typeof lessonId !== "string") {
      return NextResponse.json(
        { error: "Missing lesson ID." },
        { status: 400 }
      );
    }

    // Use server-only admin client (strictly scoped to user.id) to avoid Postgres table grant issues
    const db = createSupabaseAdminClient() ?? supabase;

    // Check if the lesson already exists in Postgres (and whether it already has a share_slug)
    const { data: existing } = await db
      .from("saved_lessons")
      .select("id, share_slug, is_public")
      .eq("id", lessonId)
      .eq("user_id", user.id)
      .maybeSingle();

    const shareSlug = existing?.share_slug || generateShareSlug(8);

    if (existing) {
      const { error } = await db
        .from("saved_lessons")
        .update({
          is_public: true,
          share_slug: shareSlug,
          ...(body.lesson?.audioPath ? { audio_path: body.lesson.audioPath } : {}),
          ...(typeof body.lesson?.audioDurationMs === "number"
            ? { audio_duration_ms: body.lesson.audioDurationMs }
            : {}),
        })
        .eq("id", lessonId)
        .eq("user_id", user.id);

      if (error) {
        return NextResponse.json(
          {
            error:
              error.message.includes("share_slug") || error.message.includes("is_public")
                ? "Please run the updated supabase/schema.sql migration to enable sharing."
                : error.message,
          },
          { status: 500 }
        );
      }
    } else if (body.lesson && Array.isArray(body.lesson.steps) && body.lesson.steps.length > 0) {
      const { error } = await db.from("saved_lessons").upsert({
        id: body.lesson.id,
        user_id: user.id,
        notebook_id: body.lesson.notebookId ?? null,
        title: body.lesson.title || "Math Lesson",
        problem: body.lesson.problem || body.lesson.title || "Math Lesson",
        topic: body.lesson.topic || "Saved Live Session",
        layout: body.lesson.layout === "two-column" ? "two-column" : "single",
        steps: body.lesson.steps,
        audio_path: body.lesson.audioPath ?? null,
        audio_duration_ms: body.lesson.audioDurationMs ?? null,
        is_public: true,
        share_slug: shareSlug,
        saved_at: body.lesson.savedAt || Date.now(),
      });

      if (error) {
        return NextResponse.json(
          {
            error:
              error.message.includes("share_slug") || error.message.includes("is_public")
                ? "Please run the updated supabase/schema.sql migration to enable sharing."
                : error.message,
          },
          { status: 500 }
        );
      }
    } else {
      return NextResponse.json(
        { error: "Lesson not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      shareSlug,
      sharePath: `/lesson/${shareSlug}`,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create share link.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
