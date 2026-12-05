import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { saveLessonAudio } from "./lessonAudioStore";
import {
  DEMO_NOTEBOOKS,
  WorksheetNotebook,
  WorksheetProblem,
  saveNotebooks,
  withBuiltInCourseNotebooks,
} from "./notebooks";
import { SavedLesson, replaceSavedLessons } from "./savedLessons";
import {
  TutorPersonaId,
  TutorPreferences,
  TutorVoiceName,
  updateTutorPrefs,
} from "./tutorPrefs";
import { LessonStep } from "./types";

export const PLAN_LIMIT_SECONDS = {
  guest: 5 * 60, // 5 min guest hackathon trial
  free: 15 * 60, // 15 min / month
  pro: 200 * 60, // 200 min / month ($19/mo)
} as const;

export interface UserProfile {
  id: string;
  email: string;
  plan: "free" | "pro";
  voice: TutorVoiceName;
  persona: TutorPersonaId;
  monthlyLiveSecondsUsed: number;
  monthlyLimitSeconds: number;
  usageResetAt: string;
}

const AUDIO_BUCKET = "lesson-audio";

export async function fetchCloudProfile(
  userId: string,
  fallbackEmail: string
): Promise<UserProfile | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, email, plan, voice, persona, monthly_live_seconds_used, usage_reset_at"
    )
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) return null;

  const plan: "free" | "pro" = data.plan === "pro" ? "pro" : "free";
  const resetDate = data.usage_reset_at ? new Date(data.usage_reset_at) : null;
  const expired = resetDate ? Date.now() >= resetDate.getTime() : false;
  const used = expired ? 0 : Number(data.monthly_live_seconds_used ?? 0);

  return {
    id: data.id,
    email: data.email || fallbackEmail,
    plan,
    voice: (data.voice as TutorVoiceName) || "Kore",
    persona: (data.persona as TutorPersonaId) || "step-by-step",
    monthlyLiveSecondsUsed: used,
    monthlyLimitSeconds: PLAN_LIMIT_SECONDS[plan],
    usageResetAt: data.usage_reset_at || new Date().toISOString(),
  };
}

export async function syncFromCloud(
  userId: string,
  fallbackEmail: string
): Promise<UserProfile | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  const [profile, nbRes, lessonRes] = await Promise.all([
    fetchCloudProfile(userId, fallbackEmail),
    supabase
      .from("notebooks")
      .select("id, title, source_name, problems, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("saved_lessons")
      .select(
        "id, notebook_id, title, problem, topic, layout, steps, audio_path, audio_duration_ms, is_public, share_slug, saved_at"
      )
      .eq("user_id", userId)
      .order("saved_at", { ascending: false })
      .limit(40),
  ]);

  if (profile) {
    updateTutorPrefs({ voice: profile.voice, persona: profile.persona });
  }

  if (!nbRes.error && Array.isArray(nbRes.data)) {
    const cloudNotebooks: WorksheetNotebook[] = nbRes.data.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      sourceName: String(row.source_name),
      createdAt: Number(row.created_at),
      problems: Array.isArray(row.problems)
        ? (row.problems as WorksheetProblem[])
        : [],
    }));
    // Keep the built-in Calculus I verified folder alongside cloud notebooks (unless dismissed)
    saveNotebooks(
      cloudNotebooks.length > 0
        ? withBuiltInCourseNotebooks(cloudNotebooks)
        : DEMO_NOTEBOOKS
    );
  }

  if (!lessonRes.error && Array.isArray(lessonRes.data)) {
    const cloudLessons: SavedLesson[] = lessonRes.data.map((row) => ({
      id: String(row.id),
      notebookId: row.notebook_id ? String(row.notebook_id) : undefined,
      title: String(row.title),
      problem: String(row.problem),
      topic: String(row.topic || "Saved Live Session"),
      layout: row.layout === "two-column" ? "two-column" : "single",
      steps: Array.isArray(row.steps) ? (row.steps as LessonStep[]) : [],
      audioPath: row.audio_path ? String(row.audio_path) : undefined,
      audioDurationMs:
        typeof row.audio_duration_ms === "number"
          ? row.audio_duration_ms
          : undefined,
      isPublic: Boolean(row.is_public),
      shareSlug: row.share_slug ? String(row.share_slug) : undefined,
      savedAt: Number(row.saved_at),
    }));
    replaceSavedLessons(cloudLessons);
  }

  return profile;
}

export async function updateCloudTutorPrefs(
  userId: string,
  prefs: Partial<TutorPreferences>
): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  await supabase
    .from("profiles")
    .update({ ...prefs, updated_at: new Date().toISOString() })
    .eq("id", userId);
}

export async function upsertCloudNotebook(
  userId: string,
  notebook: WorksheetNotebook
): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  await supabase.from("notebooks").upsert({
    id: notebook.id,
    user_id: userId,
    title: notebook.title,
    source_name: notebook.sourceName,
    problems: notebook.problems,
    created_at: notebook.createdAt,
  });
}

export async function deleteCloudNotebook(
  userId: string,
  notebookId: string
): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  await supabase
    .from("notebooks")
    .delete()
    .eq("id", notebookId)
    .eq("user_id", userId);
}

export async function uploadCloudLessonAudio(
  userId: string,
  lessonId: string,
  blob: Blob
): Promise<string | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;
  const path = `${userId}/${lessonId}.webm`;
  const { error } = await supabase.storage
    .from(AUDIO_BUCKET)
    .upload(path, blob, {
      contentType: blob.type || "audio/webm",
      upsert: true,
    });
  return error ? null : path;
}

export async function downloadCloudLessonAudio(
  lessonId: string,
  audioPath: string
): Promise<Blob | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;
  const { data, error } = await supabase.storage
    .from(AUDIO_BUCKET)
    .download(audioPath);
  if (error || !data) return null;
  // Cache locally in IndexedDB for instant offline replays
  void saveLessonAudio(lessonId, data);
  return data;
}

export async function upsertCloudSavedLesson(
  userId: string,
  lesson: SavedLesson
): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  await supabase.from("saved_lessons").upsert({
    id: lesson.id,
    user_id: userId,
    notebook_id: lesson.notebookId ?? null,
    title: lesson.title,
    problem: lesson.problem,
    topic: lesson.topic,
    layout: lesson.layout ?? "single",
    steps: lesson.steps,
    audio_path: lesson.audioPath ?? null,
    audio_duration_ms: lesson.audioDurationMs ?? null,
    ...(typeof lesson.isPublic === "boolean" ? { is_public: lesson.isPublic } : {}),
    ...(lesson.shareSlug ? { share_slug: lesson.shareSlug } : {}),
    saved_at: lesson.savedAt,
  });
}

export async function deleteCloudSavedLesson(
  userId: string,
  lessonId: string,
  audioPath?: string
): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  await supabase
    .from("saved_lessons")
    .delete()
    .eq("id", lessonId)
    .eq("user_id", userId);
  if (audioPath) {
    await supabase.storage.from(AUDIO_BUCKET).remove([audioPath]);
  }
}
