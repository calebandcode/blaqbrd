export interface WorksheetProblem {
  id: string;
  number: string;
  statement: string;
  completed: boolean;
}

export interface WorksheetNotebook {
  id: string;
  title: string;
  sourceName: string;
  createdAt: number;
  problems: WorksheetProblem[];
}

const NOTEBOOKS_STORAGE_KEY = "blaqbrd_notebooks_v1";

export const DEMO_NOTEBOOKS: WorksheetNotebook[] = [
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
    cachedSnapshot = Array.isArray(parsed)
      ? (parsed as WorksheetNotebook[])
      : [];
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
