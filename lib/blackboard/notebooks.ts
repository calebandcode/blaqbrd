import { CALC1_COURSE } from "@/lib/courses/calc1";

export interface WorksheetProblem {
  id: string;
  number: string;
  statement: string;
  completed: boolean;
  /** Optional ID linking to a hand-verified course blueprint for 0ms deterministic lessons. */
  verifiedLessonId?: string;
}

export interface WorksheetNotebook {
  id: string;
  title: string;
  sourceName: string;
  createdAt: number;
  problems: WorksheetProblem[];
}

const NOTEBOOKS_STORAGE_KEY = "blaqbrd_notebooks_v1";
const CALC1_DISMISSED_KEY = "blaqbrd_calc1_folder_dismissed_v1";

export const CALC1_COURSE_NOTEBOOK: WorksheetNotebook = {
  id: "nb-course-calc1",
  title: "Calculus I",
  sourceName: "Verified Course · 3 Units",
  createdAt: 1733350000000,
  problems: CALC1_COURSE.units.flatMap((unit) =>
    unit.lessons.map((lesson, idx) => ({
      id: lesson.id,
      number: `${unit.number}.${idx + 1}`,
      statement: `${lesson.title} — ${lesson.problem}`,
      completed: false,
      verifiedLessonId: lesson.id,
    }))
  ),
};

export const DEMO_NOTEBOOKS: WorksheetNotebook[] = [
  CALC1_COURSE_NOTEBOOK,
  {
    id: "nb-demo-algebra",
    title: "Algebra II Practice Sheet",
    sourceName: "algebra-2-worksheet.pdf",
    createdAt: 1732291200000,
    problems: [
      {
        id: "nb-demo-1",
        number: "1",
        statement: "Solve (2x + 3)(4x - 5) = 0",
        completed: true,
      },
      {
        id: "nb-demo-2",
        number: "2",
        statement: "Factor and solve x^2 - 7x + 12 = 0",
        completed: false,
      },
      {
        id: "nb-demo-3",
        number: "3",
        statement: "Solve 5x - 9 = 2x + 15",
        completed: false,
      },
      {
        id: "nb-demo-4",
        number: "4",
        statement: "Graph y = x^2 - 4 and label the vertex and roots",
        completed: false,
      },
    ],
  },
];

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedSnapshot: WorksheetNotebook[] = DEMO_NOTEBOOKS;

function emitNotebooksChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getNotebooksServerSnapshot(): WorksheetNotebook[] {
  return DEMO_NOTEBOOKS;
}

export function markBuiltInCourseDismissed(notebookId: string): void {
  if (typeof window === "undefined") return;
  if (notebookId === CALC1_COURSE_NOTEBOOK.id) {
    try {
      window.localStorage.setItem(CALC1_DISMISSED_KEY, "1");
    } catch {
      // ignore
    }
  }
}

export function withBuiltInCourseNotebooks(
  list: WorksheetNotebook[]
): WorksheetNotebook[] {
  const hasCalc1 = list.some((nb) => nb.id === CALC1_COURSE_NOTEBOOK.id);
  if (hasCalc1) return list;
  const dismissed =
    typeof window !== "undefined" &&
    window.localStorage.getItem(CALC1_DISMISSED_KEY) === "1";
  if (dismissed) return list;
  return [CALC1_COURSE_NOTEBOOK, ...list];
}

export function getNotebooksSnapshot(): WorksheetNotebook[] {
  if (typeof window === "undefined") return DEMO_NOTEBOOKS;
  try {
    const raw = window.localStorage.getItem(NOTEBOOKS_STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;
    if (raw === null) {
      cachedSnapshot = DEMO_NOTEBOOKS;
      return cachedSnapshot;
    }
    const parsed = JSON.parse(raw);
    const list: WorksheetNotebook[] = Array.isArray(parsed)
      ? (parsed as WorksheetNotebook[])
      : [];

    const merged = withBuiltInCourseNotebooks(list);
    if (merged !== list) {
      const serialized = JSON.stringify(merged);
      window.localStorage.setItem(NOTEBOOKS_STORAGE_KEY, serialized);
      cachedRaw = serialized;
    }
    cachedSnapshot = merged;
    return cachedSnapshot;
  } catch {
    cachedSnapshot = DEMO_NOTEBOOKS;
    return cachedSnapshot;
  }
}

export function subscribeNotebooks(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === NOTEBOOKS_STORAGE_KEY) {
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

export function saveNotebooks(notebooks: WorksheetNotebook[]): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(notebooks);
    window.localStorage.setItem(NOTEBOOKS_STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = notebooks;
    emitNotebooksChange();
  } catch {
    // ignore storage quota errors
  }
}

export function updateNotebooks(
  updater: (prev: WorksheetNotebook[]) => WorksheetNotebook[]
): void {
  const next = updater(getNotebooksSnapshot());
  saveNotebooks(next);
}
