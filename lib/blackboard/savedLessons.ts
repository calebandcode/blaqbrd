import { deleteLessonAudio } from "./lessonAudioStore";
import { BlackboardLesson } from "./types";

export interface SavedLesson extends BlackboardLesson {
  savedAt: number;
  notebookId?: string;
  audioPath?: string;
  isPublic?: boolean;
  shareSlug?: string;
}

const SAVED_LESSONS_STORAGE_KEY = "blaqbrd_saved_lessons_v1";
const MAX_SAVED_LESSONS = 40;
const EMPTY_LESSONS: SavedLesson[] = [];

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedSnapshot: SavedLesson[] = EMPTY_LESSONS;

function emitSavedLessonsChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getSavedLessonsServerSnapshot(): SavedLesson[] {
  return EMPTY_LESSONS;
}

export function getSavedLessonsSnapshot(): SavedLesson[] {
  if (typeof window === "undefined") return EMPTY_LESSONS;
  try {
    const raw = window.localStorage.getItem(SAVED_LESSONS_STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;
    if (raw === null) {
      cachedSnapshot = EMPTY_LESSONS;
      return cachedSnapshot;
    }
    const parsed = JSON.parse(raw);
    cachedSnapshot = Array.isArray(parsed)
      ? (parsed as SavedLesson[])
      : EMPTY_LESSONS;
    return cachedSnapshot;
  } catch {
    cachedSnapshot = EMPTY_LESSONS;
    return cachedSnapshot;
  }
}

export function subscribeSavedLessons(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SAVED_LESSONS_STORAGE_KEY) {
        cachedRaw = undefined;
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }
  return () => {
    listeners.delete(listener);
  };
}

function writeSavedLessons(lessons: SavedLesson[]): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = lessons.slice(0, MAX_SAVED_LESSONS);
    const serialized = JSON.stringify(trimmed);
    window.localStorage.setItem(SAVED_LESSONS_STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = trimmed;
    emitSavedLessonsChange();
  } catch {
    // ignore storage quota errors
  }
}

export function addSavedLesson(lesson: SavedLesson): void {
  const prev = getSavedLessonsSnapshot();
  writeSavedLessons([lesson, ...prev.filter((l) => l.id !== lesson.id)]);
}

export function replaceSavedLessons(lessons: SavedLesson[]): void {
  writeSavedLessons(lessons);
}

export function deleteSavedLesson(id: string): void {
  const prev = getSavedLessonsSnapshot();
  writeSavedLessons(prev.filter((l) => l.id !== id));
  void deleteLessonAudio(id);
}

export function formatSavedDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  if (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  ) {
    return "Today";
  }
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}
