import { VerifiedLessonBlueprint } from "@/lib/blackboard/blueprint";

export interface CourseLesson {
  id: string;
  unitId: string;
  title: string;
  problem: string;
  summary: string;
  keywords: string[];
  blueprint: VerifiedLessonBlueprint;
}

export interface CourseUnit {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  lessons: CourseLesson[];
}

export interface CourseDefinition {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  units: CourseUnit[];
}
