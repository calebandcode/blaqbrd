import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BlackboardLesson, LessonStep } from "./types";

export interface PublicSharedLesson {
  shareSlug: string;
  lesson: BlackboardLesson;
  audioUrl: string | null;
  savedAt: number;
}

const AUDIO_BUCKET = "lesson-audio";

export async function fetchPublicSharedLesson(
  slug: string
): Promise<PublicSharedLesson | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!/^[a-z0-9_-]{4,32}$/.test(cleanSlug)) return null;

  const admin = createSupabaseAdminClient();
  if (!admin) return null;

  const { data, error } = await admin
    .from("saved_lessons")
    .select(
      "id, title, problem, topic, layout, steps, audio_path, audio_duration_ms, saved_at, share_slug"
    )
    .eq("share_slug", cleanSlug)
    .eq("is_public", true)
    .maybeSingle();

  if (error || !data) return null;

  let audioUrl: string | null = null;
  if (typeof data.audio_path === "string" && data.audio_path.trim()) {
    const { data: signed } = await admin.storage
      .from(AUDIO_BUCKET)
      .createSignedUrl(data.audio_path, 3600);
    if (signed?.signedUrl) {
      audioUrl = signed.signedUrl;
    }
  }

  const lesson: BlackboardLesson = {
    id: String(data.id),
    title: String(data.title || "Math Lesson"),
    problem: String(data.problem || data.title || "Math Lesson"),
    topic: String(data.topic || "Mathematics"),
    layout: data.layout === "two-column" ? "two-column" : "single",
    steps: Array.isArray(data.steps) ? (data.steps as LessonStep[]) : [],
    audioDurationMs:
      typeof data.audio_duration_ms === "number"
        ? data.audio_duration_ms
        : undefined,
  };

  if (lesson.steps.length === 0) return null;

  return {
    shareSlug: String(data.share_slug || cleanSlug),
    lesson,
    audioUrl,
    savedAt: Number(data.saved_at || Date.now()),
  };
}
