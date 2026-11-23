export type TutorVoiceName = "Kore" | "Aoede" | "Puck" | "Fenrir" | "Charon";
export type TutorPersonaId = "step-by-step" | "exam-prep" | "socratic";

export interface TutorVoiceOption {
  id: TutorVoiceName;
  label: string;
  tagline: string;
}

export interface TutorPersonaOption {
  id: TutorPersonaId;
  label: string;
  tagline: string;
  instruction: string;
}

export interface TutorPreferences {
  voice: TutorVoiceName;
  persona: TutorPersonaId;
}

export const TUTOR_VOICES: readonly TutorVoiceOption[] = [
  { id: "Kore", label: "Kore", tagline: "Clear & steady" },
  { id: "Aoede", label: "Aoede", tagline: "Warm & friendly" },
  { id: "Puck", label: "Puck", tagline: "Upbeat & energetic" },
  { id: "Fenrir", label: "Fenrir", tagline: "Deep & calm" },
  { id: "Charon", label: "Charon", tagline: "Crisp & direct" },
];

export const TUTOR_PERSONAS: readonly TutorPersonaOption[] = [
  {
    id: "step-by-step",
    label: "Step-by-Step",
    tagline: "Patient, shows every step",
    instruction:
      "Teach patiently like Organic Chemistry Tutor / Khan Academy, showing every single intermediate algebraic and arithmetic step explicitly.",
  },
  {
    id: "exam-prep",
    label: "Exam Prep",
    tagline: "High-yield & exam traps",
    instruction:
      "Teach in crisp Exam Prep mode: highlight the key formula first, move cleanly through the essential steps, and call out common test mistakes and time-saving checks.",
  },
  {
    id: "socratic",
    label: "Socratic",
    tagline: "Hints & guided questions",
    instruction:
      "Teach in Socratic Coach mode: set up the problem clearly on the blackboard, then guide the student with short probing questions and hints so they discover key steps themselves before you box the final answer.",
  },
];

const PREFS_STORAGE_KEY = "blaqbrd_tutor_prefs_v1";
export const DEFAULT_TUTOR_PREFS: TutorPreferences = {
  voice: "Kore",
  persona: "step-by-step",
};

const VALID_VOICES = new Set<TutorVoiceName>(TUTOR_VOICES.map((v) => v.id));
const VALID_PERSONAS = new Set<TutorPersonaId>(TUTOR_PERSONAS.map((p) => p.id));

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedSnapshot: TutorPreferences = DEFAULT_TUTOR_PREFS;

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getTutorPrefsServerSnapshot(): TutorPreferences {
  return DEFAULT_TUTOR_PREFS;
}

export function getTutorPrefsSnapshot(): TutorPreferences {
  if (typeof window === "undefined") return DEFAULT_TUTOR_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;
    if (!raw) {
      cachedSnapshot = DEFAULT_TUTOR_PREFS;
      return cachedSnapshot;
    }
    const parsed = JSON.parse(raw) as Partial<TutorPreferences>;
    const voice =
      parsed.voice && VALID_VOICES.has(parsed.voice)
        ? parsed.voice
        : DEFAULT_TUTOR_PREFS.voice;
    const persona =
      parsed.persona && VALID_PERSONAS.has(parsed.persona)
        ? parsed.persona
        : DEFAULT_TUTOR_PREFS.persona;
    cachedSnapshot = { voice, persona };
    return cachedSnapshot;
  } catch {
    cachedSnapshot = DEFAULT_TUTOR_PREFS;
    return cachedSnapshot;
  }
}

export function subscribeTutorPrefs(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === PREFS_STORAGE_KEY) {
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

export function updateTutorPrefs(patch: Partial<TutorPreferences>): void {
  if (typeof window === "undefined") return;
  const next: TutorPreferences = {
    ...getTutorPrefsSnapshot(),
    ...patch,
  };
  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(PREFS_STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = next;
    emitChange();
  } catch {
    // ignore storage errors
  }
}

export function getPersonaInstruction(personaId: TutorPersonaId): string {
  return (
    TUTOR_PERSONAS.find((p) => p.id === personaId)?.instruction ??
    TUTOR_PERSONAS[0].instruction
  );
}
