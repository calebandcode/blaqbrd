import { CourseDefinition, CourseLesson } from "../types";
import { CALC1_UNIT1_LIMITS } from "./unit1Limits";
import { CALC1_UNIT2_DERIVATIVES } from "./unit2Derivatives";
import { CALC1_UNIT3_APPLICATIONS } from "./unit3Applications";

export const CALC1_COURSE: CourseDefinition = {
  id: "calc-1",
  title: "Calculus I",
  shortTitle: "Calc I",
  description:
    "15 hand-verified, step-by-step blackboard lessons covering Limits, Derivatives, and Applications — zero skipped steps, instant start, live voice Q&A.",
  units: [
    {
      id: "limits",
      number: 1,
      title: "Limits & Continuity",
      subtitle: "Factoring, conjugates, infinity, trig limits & piecewise continuity",
      lessons: CALC1_UNIT1_LIMITS,
    },
    {
      id: "derivatives",
      number: 2,
      title: "Core Derivatives",
      subtitle: "Power, Product, Quotient, Chain Rule & Implicit Differentiation",
      lessons: CALC1_UNIT2_DERIVATIVES,
    },
    {
      id: "applications",
      number: 3,
      title: "Applications of Derivatives",
      subtitle: "Tangent lines, L'Hôpital, critical points, related rates & optimization",
      lessons: CALC1_UNIT3_APPLICATIONS,
    },
  ],
};

export const ALL_CALC1_LESSONS: CourseLesson[] = CALC1_COURSE.units.flatMap(
  (unit) => unit.lessons
);

const CALC1_LESSON_MAP = new Map<string, CourseLesson>(
  ALL_CALC1_LESSONS.map((lesson) => [lesson.id, lesson])
);

export function getCalc1LessonById(id: string): CourseLesson | undefined {
  return CALC1_LESSON_MAP.get(id);
}

/**
 * Deterministic topic matcher for custom student homework prompts.
 * Scores every verified Calculus I lesson against the student's prompt using
 * keyword overlap + title/unit relevance and returns up to `limit` best matches.
 */
export function matchCalc1Lessons(prompt: string, limit = 2): CourseLesson[] {
  const normalized = prompt.toLowerCase().trim();
  if (!normalized) return [];

  const scored: Array<{ lesson: CourseLesson; score: number }> = [];

  for (const lesson of ALL_CALC1_LESSONS) {
    let score = 0;

    for (const kw of lesson.keywords) {
      const k = kw.toLowerCase();
      if (normalized.includes(k)) {
        // Longer multi-word phrases (e.g. "implicit differentiation", "quotient rule") are stronger signals
        score += k.includes(" ") ? 5 : k.length >= 5 ? 3 : 2;
      }
    }

    // Light bonus if words from the lesson title appear in the prompt
    const titleWords = lesson.title
      .toLowerCase()
      .split(/[^a-z0-9']+/)
      .filter((w) => w.length >= 4);
    for (const w of titleWords) {
      if (normalized.includes(w)) {
        score += 1;
      }
    }

    if (score >= 2) {
      scored.push({ lesson, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.lesson);
}
