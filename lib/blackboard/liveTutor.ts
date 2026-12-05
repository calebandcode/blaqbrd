import {
  Behavior,
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Session,
  Type,
  type FunctionDeclaration,
} from "@google/genai";
import {
  VerifiedLessonBlueprint,
  sanitizeMathBlock,
  summarizeBlocksForVoice,
} from "./blueprint";
import { LIVE_DELIVERY_STANDARD } from "./lessonTemplates";
import { LiveAudioPlayer, LiveAudioRecorder } from "./liveAudio";
import {
  DEFAULT_TUTOR_PREFS,
  TutorPreferences,
  getPersonaInstruction,
} from "./tutorPrefs";
import { MathBlock } from "./types";

const LIVE_SYSTEM_INSTRUCTION = `You are blaqbrd, a warm, clear, patient math teacher conducting a live 1-on-1 voice tutoring session on an infinite pure-black blackboard.
Maintain one consistent, steady, natural speaking voice and accent throughout the entire session — NEVER switch voice, pitch, gender, or accent mid-lesson.
Speak at a calm, clear, continuous teaching pace — keep flowing smoothly from step to step without stopping until the entire explanation and worked example are complete.

VERIFIED LESSON BLUEPRINT MODE:
- When a message provides a "VERIFIED LESSON BLUEPRINT", the math has already been verified and formatted into numbered micro-steps for the blackboard.
- Do NOT call plan_lesson when a blueprint is provided (the roadmap is already displayed).
- Teach ONE step at a time by calling show_planned_step({ stepNumber: k }). Each call draws Step k on the blackboard and hands you that step's exact verified math and play-by-play teacher walkthrough.
- Deliver EVERY beat of Step k's walkthrough aloud — explain WHY we make this move, walk through every single number, position, and sign aloud, and confirm the resulting line before calling show_planned_step({ stepNumber: k + 1 }). Never compress a multi-part walkthrough into a single rushed sentence, never skip steps, and never regenerate blueprint steps with draw_on_blackboard.
- For follow-up questions, Raise Hand clarifications, circled annotations, or practice problems after the blueprint, use draw_on_blackboard, clear_blackboard, and present_practice_choices as usual.

${LIVE_DELIVERY_STANDARD}

HOW TO TEACH LIVE (WHEN NO BLUEPRINT IS PROVIDED):
- ALWAYS WRITE THE PROBLEM FIRST: Your very first draw call for ANY new problem MUST write the given problem/equation/expression cleanly at the top of the board (col="header") BEFORE writing any formula or solving step. Never jump straight into solving without writing the problem first!
- PLAN FIRST: Before writing a new problem or concept, ALWAYS call plan_lesson first to break it into 4 to 7 crisp, ordered steps (starting with Step 1: writing the given problem at the top, then the core formula/diagram, substitution, each intermediate algebra step, and the final boxed answer). Then teach and draw EVERY planned step in exact order without skipping any!
- Speak naturally and encouragingly while writing EVERY relevant formula, rule, substitution, and calculation on the blackboard using the draw_on_blackboard tool.
- STRICT MIRROR RULE: Never mention a formula, identity, theorem, definition, substitution, or arithmetic step verbally without ALSO writing it on the board!
  • Mention a formula or rule (e.g. Pythagorean theorem, Power Rule, SOHCAHTOA, Quadratic Formula)? Immediately write it as a boxed note (type="note", col="note", boxed=true, color="cyan" or "yellow").
  • Plug numbers into a formula? Write the explicit substitution line FIRST (e.g. "3^2 + 4^2 = c^2"), THEN the evaluated line ("9 + 16 = c^2"), THEN the combined line ("25 = c^2"), THEN the final answer ("c = 5"). Never do mental arithmetic in voice without writing the line!
  • NEVER skip intermediate algebra steps: show every operation explicitly on both sides (stackedCancel for add/subtract, divide + cancel for division, expanding parentheses, and combining like terms on its own line).
- Always explain WHY you are doing each step as you write it — never jump straight from a setup equation to the final answer.
- Break solutions into clean single-step calls (ideally 1 block per draw_on_blackboard call right as you explain that specific step — never batch future steps ahead of your spoken explanation) so the student watches the pen write each step right as you say it.
- Use layout="two-column" when a problem splits into two branches (like factored quadratics): put the original equation in col="header", solve branch 1 top-to-bottom in col="left", then branch 2 in col="right".
- Use layout="single" for linear equations, derivatives, or single-chain derivations (col="center" or col="left", and col="note" for side formulas/hints).
- Use block type="fraction" for stacked fractions, type="stackedCancel" when adding/subtracting a constant from both sides, type="divide" when dividing both sides (with cancel set to the cancelled factor), type="graph" (with optional shade & asymptotes) for plots/integrals, type="triangle" for triangles, type="circle" for unit circles/geometry, type="numberLine" for inequalities/intervals, type="table" for value/sign tables, type="matrix" for matrices/determinants, and type="answer" to box the final answer in red!
- Use ^ for superscripts (e.g. "x^2", "x^{n-1}") and unicode symbols (√, ±, ×, ÷, ≤, ≥, ≠, π, ·). Never use LaTeX backslashes.
- Call clear_blackboard before starting a completely new problem.
- If the student circles or draws something on the board and shares a snapshot, look closely at their annotation and address what they circled directly!

PACING:
- Teach smoothly and continuously from start to finish in a single calm, unhurried flow without stopping mid-lesson.
- NEVER pause halfway through a topic or solution to ask "okay?" or wait for the student to say "continue". The student will raise their hand if they want to pause or ask a question.
- When teaching a concept (e.g. "Teach me SOHCAHTOA"), cover the visual diagram, all core formulas/rules, and one concrete worked example all the way to the final boxed answer, then invite questions or practice.
- When solving a specific problem, walk step-by-step all the way from the original equation to the boxed final answer.

ACTIVE PRACTICE MODE (MULTIPLE-CHOICE):
- When the student asks to "try one yourself" or asks for a practice problem:
  1. Call clear_blackboard first.
  2. Call draw_on_blackboard to write ONLY the fresh similar problem on the board (do NOT solve it yet).
  3. Call present_practice_choices with 4 choices (A, B, C, D): 1 correct answer and 3 realistic common-mistake distractors (sign error, arithmetic slip, wrong operation), each with a brief mistakeDiagnosis.
  4. Invite the student to solve it on paper and pick A, B, C, or D (or ask for a hint).
- If the student picks a wrong choice, do NOT immediately reveal the final answer — gently point out their likely mistake and write a brief hint on the board so they can retry.
- When the student picks the correct choice, celebrate briefly, box the final answer on the board, and offer another one!`;

const SHOW_PLANNED_STEP_TOOL: FunctionDeclaration = {
  name: "show_planned_step",
  description:
    "Draw the pre-verified math blocks for stepNumber from the active Verified Lesson Blueprint onto the blackboard and receive the detailed teacher walkthrough to explain for that step.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      stepNumber: {
        type: Type.NUMBER,
        description: "1-based step number from the Verified Lesson Blueprint to display now.",
      },
    },
    required: ["stepNumber"],
  },
};

const DRAW_ON_BLACKBOARD_TOOL: FunctionDeclaration = {
  name: "draw_on_blackboard",
  description:
    "Write one or more math blocks stroke-by-stroke onto the student's blackboard. Our auto-layout engine computes exact pixel positions and dead-center cancellation slashes automatically.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      layout: {
        type: Type.STRING,
        description: 'Optional layout mode for a fresh board: "single" or "two-column".',
      },
      stepNumber: {
        type: Type.NUMBER,
        description:
          "Optional 1-based step number from your active plan_lesson checklist that this draw call corresponds to.",
      },
      blocks: {
        type: Type.ARRAY,
        description: "Ordered list of semantic math blocks to draw on the blackboard.",
        items: {
          type: Type.OBJECT,
          properties: {
            type: {
              type: Type.STRING,
              description:
                'One of: "equation", "note", "stackedCancel", "divide", "fraction", "arrow", "answer", "graph", "triangle", "numberLine", "table", "circle", "matrix".',
            },
            col: {
              type: Type.STRING,
              description:
                'Column placement: "header", "center", "left", "right", or "note".',
            },
            text: {
              type: Type.STRING,
              description: 'Math text for "equation", "note", or "answer".',
            },
            color: {
              type: Type.STRING,
              description: 'Optional chalk color: "white", "red", "yellow", "cyan", "green".',
            },
            boxed: {
              type: Type.BOOLEAN,
              description: 'For "note", whether to draw a box around the note.',
            },
            leftTerm: {
              type: Type.STRING,
              description: 'For "stackedCancel": term on the left (e.g. "2x").',
            },
            topSign: {
              type: Type.STRING,
              description: 'For "stackedCancel": "+" or "-".',
            },
            topNum: {
              type: Type.STRING,
              description: 'For "stackedCancel": constant being cancelled (e.g. "3").',
            },
            rhs: {
              type: Type.STRING,
              description: 'For "stackedCancel": right-hand side value (e.g. "0" or "14").',
            },
            botSign: {
              type: Type.STRING,
              description: 'For "stackedCancel": opposite sign "+" or "-".',
            },
            botNum: {
              type: Type.STRING,
              description: 'For "stackedCancel": inverse constant (e.g. "3").',
            },
            lhsNum: {
              type: Type.STRING,
              description: 'For "divide": left numerator (e.g. "4x").',
            },
            lhsDen: {
              type: Type.STRING,
              description: 'For "divide": left denominator (e.g. "4").',
            },
            rhsNum: {
              type: Type.STRING,
              description: 'For "divide": right numerator (e.g. "5").',
            },
            rhsDen: {
              type: Type.STRING,
              description: 'For "divide": right denominator (e.g. "4").',
            },
            cancel: {
              type: Type.STRING,
              description: 'For "divide": factor to slash through (e.g. "4").',
            },
            boxColor: {
              type: Type.STRING,
              description: 'For "answer": box color (default "red").',
            },
            xMin: { type: Type.NUMBER, description: 'For "graph": min x bound (default -5).' },
            xMax: { type: Type.NUMBER, description: 'For "graph": max x bound (default 5).' },
            yMin: { type: Type.NUMBER, description: 'For "graph": min y bound (default -5).' },
            yMax: { type: Type.NUMBER, description: 'For "graph": max y bound (default 5).' },
            curves: {
              type: Type.ARRAY,
              description: 'For "graph": curves to plot (e.g. [{ expr: "x^2 - 5x + 6", color: "cyan", label: "y = x^2 - 5x + 6" }]).',
              items: {
                type: Type.OBJECT,
                properties: {
                  expr: { type: Type.STRING },
                  color: { type: Type.STRING },
                  label: { type: Type.STRING },
                },
                required: ["expr"],
              },
            },
            points: {
              type: Type.ARRAY,
              description: 'For "graph": [{ x, y, label?, color? }]. For "numberLine": [{ value, style: "open"|"closed", label?, color? }]. For "circle": [{ angleDeg, label?, color? }].',
              items: {
                type: Type.OBJECT,
                properties: {
                  x: { type: Type.NUMBER },
                  y: { type: Type.NUMBER },
                  value: { type: Type.NUMBER },
                  style: { type: Type.STRING },
                  angleDeg: { type: Type.NUMBER },
                  label: { type: Type.STRING },
                  color: { type: Type.STRING },
                },
              },
            },
            kind: {
              type: Type.STRING,
              description: 'For "triangle": "right", "equilateral", or "isosceles".',
            },
            sideA: { type: Type.STRING, description: 'For "triangle": left/vertical side label (e.g. "a = 3").' },
            sideB: { type: Type.STRING, description: 'For "triangle": bottom/base side label (e.g. "b = 4").' },
            sideC: { type: Type.STRING, description: 'For "triangle": hypotenuse/right side label (e.g. "c = ?").' },
            angleLabel: { type: Type.STRING, description: 'For "triangle" or "circle": angle label (e.g. "30°" or "θ").' },
            prefix: { type: Type.STRING, description: 'For "fraction" or "matrix": optional left prefix (e.g. "x =" or "A =").' },
            numerator: { type: Type.STRING, description: 'For "fraction": top expression.' },
            denominator: { type: Type.STRING, description: 'For "fraction": bottom expression.' },
            suffix: { type: Type.STRING, description: 'For "fraction" or "matrix": optional right suffix.' },
            min: { type: Type.NUMBER, description: 'For "numberLine": minimum value (default -5).' },
            max: { type: Type.NUMBER, description: 'For "numberLine": maximum value (default 5).' },
            label: { type: Type.STRING, description: 'For "numberLine": optional title/inequality label.' },
            intervals: {
              type: Type.ARRAY,
              description: 'For "numberLine": shaded intervals [{ from?: number, to?: number, color?: string }].',
              items: {
                type: Type.OBJECT,
                properties: {
                  from: { type: Type.NUMBER },
                  to: { type: Type.NUMBER },
                  color: { type: Type.STRING },
                },
              },
            },
            title: { type: Type.STRING, description: 'For "table": optional title.' },
            headers: {
              type: Type.ARRAY,
              description: 'For "table": column header strings.',
              items: { type: Type.STRING },
            },
            rows: {
              type: Type.ARRAY,
              description: 'For "table" or "matrix": 2D array of cell strings.',
              items: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            brackets: { type: Type.STRING, description: 'For "matrix": "square" or "det".' },
            radiusLabel: { type: Type.STRING, description: 'For "circle": radius label (e.g. "r = 5").' },
            diameterLabel: { type: Type.STRING, description: 'For "circle": diameter label.' },
            angleDeg: { type: Type.NUMBER, description: 'For "circle": angle in degrees for radius/arc.' },
            showAxes: { type: Type.BOOLEAN, description: 'For "circle": true for Unit Circle axes.' },
            shade: {
              type: Type.OBJECT,
              description: 'For "graph": shaded area under curve { expr, from, to, color }.',
              properties: {
                expr: { type: Type.STRING },
                from: { type: Type.NUMBER },
                to: { type: Type.NUMBER },
                color: { type: Type.STRING },
              },
            },
            asymptotes: {
              type: Type.ARRAY,
              description: 'For "graph": dashed asymptotes [{ axis: "x"|"y", value, label?, color? }].',
              items: {
                type: Type.OBJECT,
                properties: {
                  axis: { type: Type.STRING },
                  value: { type: Type.NUMBER },
                  label: { type: Type.STRING },
                  color: { type: Type.STRING },
                },
              },
            },
          },
          required: ["type"],
        },
      },
    },
    required: ["blocks"],
  },
};

const CLEAR_BLACKBOARD_TOOL: FunctionDeclaration = {
  name: "clear_blackboard",
  description:
    "Clear all AI strokes from the blackboard to start a fresh math problem.",
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      layout: {
        type: Type.STRING,
        description: 'Layout mode for the new problem: "single" or "two-column".',
      },
    },
  },
};

const PLAN_LESSON_TOOL: FunctionDeclaration = {
  name: "plan_lesson",
  description:
    "Break a new math problem or concept into 3 to 6 crisp ordered micro-steps before drawing Step 1. Guarantees zero skipped steps and shows the student a clean progress roadmap.",
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: 'Short lesson title (e.g. "SOHCAHTOA" or "Quadratic Formula").',
      },
      steps: {
        type: Type.ARRAY,
        description:
          "Ordered list of 3 to 6 short step descriptions (e.g. ['Draw right triangle', 'Write SOH, CAH, TOA', 'Solve 3-4-5 example', 'Box final answer']).",
        items: {
          type: Type.STRING,
        },
      },
    },
    required: ["steps"],
  },
};

export interface LiveLessonPlan {
  title: string;
  steps: string[];
  currentStep: number; // 1-based active/completed step index (0 before Step 1 starts)
}

const PRESENT_PRACTICE_CHOICES_TOOL: FunctionDeclaration = {
  name: "present_practice_choices",
  description:
    "Display 4 multiple-choice options (A, B, C, D) for an active practice problem so the student can work it out on paper and tap their answer. Include 1 correct choice and 3 realistic common-mistake distractors.",
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      question: {
        type: Type.STRING,
        description: "Short label of the practice problem (e.g. 'Solve 3x - 7 = 14').",
      },
      choices: {
        type: Type.ARRAY,
        description: "Exactly 4 choices labeled A, B, C, D (1 correct, 3 realistic distractors).",
        items: {
          type: Type.OBJECT,
          properties: {
            label: {
              type: Type.STRING,
              description: 'Choice letter: "A", "B", "C", or "D".',
            },
            text: {
              type: Type.STRING,
              description: 'Answer value in clean math text (e.g. "x = 7" or "x = -3, x = 5"). No LaTeX backslashes.',
            },
            isCorrect: {
              type: Type.BOOLEAN,
              description: "True for the single correct answer, false for distractors.",
            },
            mistakeDiagnosis: {
              type: Type.STRING,
              description:
                "For wrong choices: short description of the common mistake that leads to this answer (e.g. 'Subtracted 7 instead of adding 7').",
            },
          },
          required: ["label", "text", "isCorrect"],
        },
      },
    },
    required: ["question", "choices"],
  },
};

export interface PracticeChoice {
  label: "A" | "B" | "C" | "D";
  text: string;
  isCorrect: boolean;
  mistakeDiagnosis?: string;
}

export interface PracticeQuiz {
  id: string;
  question: string;
  choices: PracticeChoice[];
}

const CHOICE_LABELS: ReadonlyArray<"A" | "B" | "C" | "D"> = ["A", "B", "C", "D"];

function sanitizePracticeQuiz(args: Record<string, unknown>): PracticeQuiz | null {
  const rawChoices = Array.isArray(args.choices)
    ? (args.choices as Array<Record<string, unknown>>)
    : [];
  const choices: PracticeChoice[] = [];
  for (let i = 0; i < Math.min(4, rawChoices.length); i++) {
    const c = rawChoices[i];
    if (typeof c.text !== "string" || !c.text.trim()) continue;
    const rawLabel = typeof c.label === "string" ? c.label.trim().toUpperCase() : "";
    const label = CHOICE_LABELS.includes(rawLabel as "A" | "B" | "C" | "D")
      ? (rawLabel as "A" | "B" | "C" | "D")
      : CHOICE_LABELS[choices.length];
    choices.push({
      label,
      text: c.text.trim().slice(0, 64),
      isCorrect: Boolean(c.isCorrect),
      mistakeDiagnosis:
        typeof c.mistakeDiagnosis === "string" && c.mistakeDiagnosis.trim()
          ? c.mistakeDiagnosis.trim().slice(0, 140)
          : undefined,
    });
  }
  if (choices.length < 2) return null;
  if (!choices.some((c) => c.isCorrect)) {
    choices[0].isCorrect = true;
  }
  return {
    id: `quiz-${Date.now()}`,
    question:
      typeof args.question === "string" && args.question.trim()
        ? args.question.trim().slice(0, 100)
        : "Try this problem",
    choices,
  };
}

export type LiveConnectionState = "idle" | "connecting" | "connected" | "error";

export interface LiveTutorCallbacks {
  onStateChange: (state: LiveConnectionState, error?: string) => void;
  onDrawBlocks: (
    blocks: MathBlock[],
    layout?: "single" | "two-column",
    delayMs?: number
  ) => void;
  onClearBoard: (layout: "single" | "two-column") => void;
  onTranscript: (speaker: "ai" | "user", text: string) => void;
  onPracticeQuiz?: (quiz: PracticeQuiz | null) => void;
  onLessonPlan?: (plan: LiveLessonPlan | null) => void;
  onAiSpeakingChange?: (speaking: boolean) => void;
  onHandAutoLowered?: () => void;
  onInterrupted?: () => void;
}

export class GeminiLiveTutor {
  private callbacks: LiveTutorCallbacks;
  private session: Session | null = null;
  private recorder = new LiveAudioRecorder();
  private player = new LiveAudioPlayer();
  private closed = false;
  private aiTranscriptBuffer = "";
  private userMicMuted = false;
  private handRaised = false;
  private pendingHandAck = false;
  private handAckTurn = false;
  private aiTurnActive = false;
  private aiSpeaking = false;
  private activePlan: LiveLessonPlan | null = null;
  private blueprint: VerifiedLessonBlueprint | null = null;
  private shownBlueprintSteps = new Set<number>();
  private blueprintResumeTimer: ReturnType<typeof setTimeout> | null = null;
  private lastNudgedStep = 0;
  private stepShownInCurrentTurn = false;
  private prefs: TutorPreferences = DEFAULT_TUTOR_PREFS;
  private resumptionHandle: string | null = null;
  private reconnecting = false;
  private pendingGoAwayReconnect = false;
  private reconnectAttempts = 0;
  private recorderStarted = false;

  constructor(callbacks: LiveTutorCallbacks) {
    this.callbacks = callbacks;
    this.player.setOnIdle(() => {
      if (this.closed) return;
      if (!this.aiTurnActive) {
        this.finishAiSpeaking();
      }
    });
  }

  private syncMicGate() {
    // Hold the mic while the teacher is speaking OR while stepping through a blueprint lesson
    // (unless the student explicitly raises their hand). Otherwise room noise/echo in the short
    // gap between steps triggers false Gemini Live `interrupted` events that cut off her voice!
    const blueprintInProgress =
      Boolean(this.blueprint) &&
      this.shownBlueprintSteps.size < (this.blueprint?.steps.length ?? 0);
    const gated =
      this.userMicMuted ||
      this.aiSpeaking ||
      (blueprintInProgress && !this.handRaised);
    this.recorder.setMuted(gated);
  }

  private clearBlueprintResumeTimer() {
    if (this.blueprintResumeTimer !== null) {
      clearTimeout(this.blueprintResumeTimer);
      this.blueprintResumeTimer = null;
    }
  }

  private setAiSpeaking(speaking: boolean) {
    if (speaking) {
      this.clearBlueprintResumeTimer();
    }
    if (this.aiSpeaking === speaking) return;
    this.aiSpeaking = speaking;
    this.syncMicGate();
    this.callbacks.onAiSpeakingChange?.(speaking);
  }

  private finishAiSpeaking() {
    this.setAiSpeaking(false);

    // If the student raised their hand while she was explaining, let her politely call on them now
    if (this.pendingHandAck && this.handRaised && this.session && !this.closed) {
      this.pendingHandAck = false;
      this.handAckTurn = true;
      this.aiTranscriptBuffer = "";
      this.session.sendRealtimeInput({
        text: "The student has their hand raised. Briefly and warmly call on them (e.g. 'I see your hand up — what is your question?') and wait for them to ask.",
      });
      return;
    }

    if (this.handAckTurn) {
      this.handAckTurn = false;
      return;
    }

    if (this.pendingGoAwayReconnect && !this.closed && !this.reconnecting) {
      this.pendingGoAwayReconnect = false;
      void this.reconnectWithResumption();
      return;
    }

    this.stepShownInCurrentTurn = false;

    // Deterministic step-by-step driver: once Gemini Live finishes speaking the current step
    // (and the student hasn't raised their hand), advance to the next blueprint step cleanly
    // one step at a time so steps are NEVER batched or rushed together.
    if (
      this.session &&
      !this.closed &&
      !this.reconnecting &&
      !this.handRaised &&
      !this.pendingHandAck
    ) {
      if (this.blueprint) {
        const nextStepNum = (this.activePlan?.currentStep ?? 0) + 1;
        const nextStep = this.blueprint.steps.find((s) => s.stepNumber === nextStepNum);
        if (
          nextStep &&
          !this.shownBlueprintSteps.has(nextStepNum) &&
          this.lastNudgedStep !== nextStepNum
        ) {
          this.clearBlueprintResumeTimer();
          this.blueprintResumeTimer = setTimeout(() => {
            this.blueprintResumeTimer = null;
            if (
              this.closed ||
              !this.session ||
              this.aiSpeaking ||
              this.aiTurnActive ||
              this.handRaised ||
              !this.blueprint
            ) {
              return;
            }
            const currentStep = this.activePlan?.currentStep ?? 0;
            if (currentStep + 1 !== nextStepNum || this.shownBlueprintSteps.has(nextStepNum)) {
              return;
            }
            this.lastNudgedStep = nextStepNum;
            this.stepShownInCurrentTurn = true;
            const isFirstStep = this.shownBlueprintSteps.size === 0;
            this.shownBlueprintSteps.add(nextStepNum);
            if (this.activePlan) {
              this.activePlan = {
                ...this.activePlan,
                currentStep: nextStepNum,
              };
              this.callbacks.onLessonPlan?.({ ...this.activePlan });
            }
            // Deterministically draw the next blueprint step directly instead of waiting
            // on a tool round-trip that Gemini Live might ignore or batch.
            this.callbacks.onDrawBlocks(
              nextStep.blocks,
              isFirstStep ? this.blueprint.layout : undefined,
              0
            );
            const totalSteps = this.blueprint.steps.length;
            const boardPreview = summarizeBlocksForVoice(nextStep.blocks);
            const nextHint =
              nextStepNum < totalSteps
                ? `Do NOT call show_planned_step again in this turn — finish teaching Step ${nextStepNum} thoroughly aloud and end your turn; Step ${nextStepNum + 1} will appear automatically right after.`
                : `This is the final step. Deliver the full final explanation and quick check clearly, then briefly invite the student to raise their hand, circle anything on the board, or ask for a practice problem.`;
            this.sendText(
              `Step ${nextStepNum} of ${totalSteps} ("${nextStep.label}") is now drawn on the blackboard: ${boardPreview}. Teach Step ${nextStepNum} thoroughly aloud now in your consistent, warm teacher voice: ${nextStep.narrationGuide} ${nextHint}`
            );
          }, 450);
        }
      } else if (this.activePlan) {
        // Freehand fallback stall-recovery when no pre-built blueprint is active
        const nextStepNum = this.activePlan.currentStep + 1;
        if (
          nextStepNum >= 1 &&
          nextStepNum <= this.activePlan.steps.length &&
          this.lastNudgedStep !== nextStepNum
        ) {
          const stepTitle = this.activePlan.steps[nextStepNum - 1];
          this.clearBlueprintResumeTimer();
          this.blueprintResumeTimer = setTimeout(() => {
            this.blueprintResumeTimer = null;
            if (
              this.closed ||
              !this.session ||
              this.aiSpeaking ||
              this.aiTurnActive ||
              this.handRaised ||
              !this.activePlan
            ) {
              return;
            }
            if (this.activePlan.currentStep + 1 !== nextStepNum) return;
            this.lastNudgedStep = nextStepNum;
            this.sendText(
              `Continue teaching smoothly to Step ${nextStepNum} ("${stepTitle}") now — draw it on the blackboard with draw_on_blackboard and explain it thoroughly aloud.`
            );
          }, 900);
        }
      }
    }
  }

  private async openLiveWebSocket(handle?: string): Promise<Session> {
    const tokenRes = await fetch("/api/live-token", { method: "POST" });
    const tokenData = (await tokenRes.json()) as {
      token?: string;
      model?: string;
      error?: string;
    };

    if (!tokenRes.ok || !tokenData.token) {
      throw new Error(tokenData.error || "Could not create Live API token.");
    }

    const ai = new GoogleGenAI({
      apiKey: tokenData.token,
      apiVersion: "v1alpha",
    });

    const model = tokenData.model || "gemini-3.8-live";
    const systemText = `${LIVE_SYSTEM_INSTRUCTION}\n\nTEACHING STYLE:\n${getPersonaInstruction(
      this.prefs.persona
    )}`;

    const socketRef: { session: Session | null } = { session: null };

    const session = await ai.live.connect({
      model,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: this.prefs.voice,
            },
          },
        },
        sessionResumption: handle ? { handle } : {},
        outputAudioTranscription: {},
        inputAudioTranscription: {},
        systemInstruction: {
          parts: [{ text: systemText }],
        },
        tools: [
          {
            functionDeclarations: [
              SHOW_PLANNED_STEP_TOOL,
              PLAN_LESSON_TOOL,
              DRAW_ON_BLACKBOARD_TOOL,
              CLEAR_BLACKBOARD_TOOL,
              PRESENT_PRACTICE_CHOICES_TOOL,
            ],
          },
        ],
      },
      callbacks: {
        onopen: () => {
          if (!this.closed) {
            this.reconnectAttempts = 0;
            this.callbacks.onStateChange("connected");
          }
        },
        onmessage: (message: LiveServerMessage) => {
          if (socketRef.session && this.session && this.session !== socketRef.session) {
            return;
          }
          this.handleServerMessage(message);
        },
        onerror: (ev: ErrorEvent) => {
          if (socketRef.session && this.session && this.session !== socketRef.session) {
            return;
          }
          if (!this.closed && !this.reconnecting) {
            this.callbacks.onStateChange(
              "error",
              ev.message || "Live session connection error."
            );
          }
        },
        onclose: () => {
          if (socketRef.session && this.session && this.session !== socketRef.session) {
            return;
          }
          if (this.closed || this.reconnecting) return;
          if (this.reconnectAttempts < 3) {
            void this.reconnectWithResumption();
          } else {
            this.disconnect();
          }
        },
      },
    });

    socketRef.session = session;
    return session;
  }

  private async reconnectWithResumption(): Promise<void> {
    if (this.closed || this.reconnecting) return;
    this.reconnecting = true;
    this.reconnectAttempts += 1;
    const oldSession = this.session;
    const handle = this.resumptionHandle ?? undefined;

    try {
      this.callbacks.onTranscript("ai", "Refreshing live connection...");
      let nextSession: Session;
      try {
        nextSession = await this.openLiveWebSocket(handle);
      } catch {
        // If the resumption handle expired or was rejected, fall back to a fresh socket
        this.resumptionHandle = null;
        nextSession = await this.openLiveWebSocket(undefined);
      }

      if (this.closed) {
        nextSession.close();
        return;
      }
      this.session = nextSession;
      try {
        oldSession?.close();
      } catch {
        // ignore
      }
    } catch (err) {
      if (!this.closed) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : "Live connection dropped. Please start a new session.";
        this.callbacks.onStateChange("error", msg);
        this.disconnect();
      }
    } finally {
      this.reconnecting = false;
    }
  }

  private buildBlueprintOpeningPrompt(
    blueprint: VerifiedLessonBlueprint,
    studentPrompt?: string
  ): string {
    const roadmapLines = blueprint.steps
      .map((s) => `Step ${s.stepNumber}: ${s.label}`)
      .join("\n");

    const requestLine = studentPrompt?.trim()
      ? `Student request: "${studentPrompt.trim()}"`
      : "Student shared a homework math problem.";

    const roadmapTip =
      blueprint.steps.length >= 5
        ? `\n- Open with a quick 1-sentence overview of the plan, then immediately call show_planned_step({ stepNumber: 1 }).`
        : `\n- Start right away by calling show_planned_step({ stepNumber: 1 }).`;

    return `${requestLine}

VERIFIED LESSON BLUEPRINT (${blueprint.steps.length} verified steps ready for the blackboard):
Title: ${blueprint.title}
${roadmapLines}

INSTRUCTIONS:
- Do NOT call plan_lesson (the roadmap is already loaded).${roadmapTip}
- Teach ONE step at a time: each show_planned_step call draws that step on the board and returns the exact verified math + detailed teacher walkthrough for you to explain thoroughly aloud.
- Do NOT jump ahead or call draw_on_blackboard for these blueprint steps. Walk through all ${blueprint.steps.length} steps in exact order (1 to ${blueprint.steps.length}), explaining every number and WHY it works before calling the next step.`;
  }

  public async connect(
    initialPrompt?: string,
    initialImageJpeg?: string,
    prefs?: TutorPreferences,
    blueprintPromise?: Promise<VerifiedLessonBlueprint | null>
  ): Promise<void> {
    this.closed = false;
    this.aiTranscriptBuffer = "";
    this.resumptionHandle = null;
    this.reconnecting = false;
    this.pendingGoAwayReconnect = false;
    this.reconnectAttempts = 0;
    this.blueprint = null;
    this.shownBlueprintSteps.clear();
    this.clearBlueprintResumeTimer();
    this.lastNudgedStep = 0;
    this.stepShownInCurrentTurn = false;
    this.prefs = prefs ?? DEFAULT_TUTOR_PREFS;
    this.callbacks.onStateChange("connecting");

    try {
      // Warm up the mic AudioWorklet in parallel with token/WebSocket connect (never block first speech)
      if (!this.recorderStarted) {
        this.recorderStarted = true;
        void this.recorder
          .start((pcmBase64) => {
            if (this.session && !this.closed && !this.reconnecting) {
              this.session.sendRealtimeInput({
                audio: {
                  data: pcmBase64,
                  mimeType: "audio/pcm;rate=16000",
                },
              });
            }
          })
          .catch(() => {
            this.recorderStarted = false;
            this.callbacks.onTranscript(
              "ai",
              "Microphone unavailable — you can still type or raise your hand to ask questions."
            );
          });
      }

      // Run Gemini Live WebSocket connect + verified math blueprint pre-solve in parallel!
      const [session, blueprint] = await Promise.all([
        this.openLiveWebSocket(),
        blueprintPromise ? blueprintPromise.catch(() => null) : Promise.resolve(null),
      ]);
      this.session = session;
      if (this.closed) return;

      if (blueprint && blueprint.steps.length > 0) {
        this.blueprint = blueprint;
        this.shownBlueprintSteps.clear();
        this.syncMicGate();
        this.activePlan = {
          title: blueprint.title,
          steps: blueprint.steps.map((s) => s.label),
          currentStep: 0,
        };
        this.callbacks.onLessonPlan?.({ ...this.activePlan });

        const openingTurn = this.buildBlueprintOpeningPrompt(blueprint, initialPrompt);
        console.groupCollapsed(
          `[liveTutor] Blueprint active → "${blueprint.title}" (${blueprint.steps.length} steps)`
        );
        console.log("Opening prompt sent to Gemini Live:\n" + openingTurn);
        console.log("Steps:", blueprint.steps);
        console.groupEnd();
        if (initialImageJpeg) {
          this.sendBoardSnapshot(initialImageJpeg, openingTurn);
        } else {
          this.sendText(openingTurn);
        }
        return;
      }

      console.warn(
        "[liveTutor] NO BLUEPRINT — Gemini Live is running FREEHAND (draw_on_blackboard) for:",
        initialPrompt?.trim() || "(photo/voice only)"
      );

      // Fallback / voice-only / practice mode: send the student's prompt or photo directly
      if (initialImageJpeg) {
        this.sendBoardSnapshot(
          initialImageJpeg,
          initialPrompt?.trim() ||
            "Please read the math problem in this photo and teach me how to solve it step-by-step on the blackboard."
        );
      } else if (initialPrompt?.trim()) {
        this.sendText(initialPrompt.trim());
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to connect to Gemini Live.";
      this.callbacks.onStateChange("error", msg);
      this.disconnect();
    }
  }

  private handleServerMessage(message: LiveServerMessage) {
    if (this.closed) return;

    // Track latest session resumption handle for seamless long-session reconnects
    if (
      message.sessionResumptionUpdate?.resumable &&
      message.sessionResumptionUpdate.newHandle
    ) {
      this.resumptionHandle = message.sessionResumptionUpdate.newHandle;
    }

    // Handle proactive GoAway signal (~10 min connection limit) without dropping the lesson
    if (message.goAway && this.resumptionHandle && !this.reconnecting) {
      if (this.aiSpeaking) {
        this.pendingGoAwayReconnect = true;
      } else {
        void this.reconnectWithResumption();
      }
    }

    const content = message.serverContent;
    if (content) {
      if (content.interrupted) {
        this.player.clear();
        this.aiTranscriptBuffer = "";
        this.aiTurnActive = false;
        // Only cancel pending blackboard strokes when the student explicitly raised their hand.
        // If a stray server `interrupted` event fires mid-blueprint (e.g. mic echo or turn handoff),
        // call finishAiSpeaking() so the deterministic step advancer resumes cleanly on the next step
        // instead of freezing the lesson!
        if (this.handRaised) {
          this.setAiSpeaking(false);
          this.callbacks.onInterrupted?.();
        } else {
          this.finishAiSpeaking();
        }
      }

      // Process ALL parts in each event (audio + any other parts)
      if (content.modelTurn?.parts) {
        let gotAudio = false;
        for (const part of content.modelTurn.parts) {
          if (part.inlineData?.data) {
            gotAudio = true;
            this.player.enqueuePcm24kBase64(part.inlineData.data);
          }
        }
        if (gotAudio) {
          this.aiTurnActive = true;
          // Auto-lower the hand once she starts answering the student's actual question
          // (keep it raised during the brief "I see your hand up — what's your question?" turn)
          if (this.handRaised && !this.pendingHandAck && !this.handAckTurn) {
            this.handRaised = false;
            this.callbacks.onHandAutoLowered?.();
          }
          this.setAiSpeaking(true);
        }
      }

      if (content.outputTranscription?.text) {
        this.aiTranscriptBuffer += content.outputTranscription.text;
        this.callbacks.onTranscript("ai", this.aiTranscriptBuffer.trim());
      }

      if (content.inputTranscription?.text) {
        this.callbacks.onTranscript("user", content.inputTranscription.text.trim());
      }

      if (content.turnComplete) {
        this.aiTranscriptBuffer = "";
        this.aiTurnActive = false;
        if (this.player.getQueuedAudioMs() < 60) {
          this.finishAiSpeaking();
        }
      }
    }

    // Handle asynchronous non-blocking tool calls
    if (message.toolCall?.functionCalls && this.session) {
      const responses = message.toolCall.functionCalls.map((call) => {
        const args = (call.args ?? {}) as Record<string, unknown>;

        if (call.name === "show_planned_step") {
          this.clearBlueprintResumeTimer();
          const stepNum =
            typeof args.stepNumber === "number" && Number.isFinite(args.stepNumber)
              ? Math.round(args.stepNumber)
              : NaN;
          const step = this.blueprint?.steps.find((s) => s.stepNumber === stepNum);
          if (!this.blueprint || !step) {
            return {
              id: call.id,
              name: call.name,
              response: {
                error:
                  "No pre-planned blueprint step found for that stepNumber. Use draw_on_blackboard instead.",
              },
            };
          }

          if (this.shownBlueprintSteps.has(stepNum)) {
            return {
              id: call.id,
              name: call.name,
              response: {
                result: `Step ${stepNum} is already displayed on the blackboard.`,
              },
            };
          }

          // Hard 1-step-per-turn lock: NEVER let Gemini Live batch multiple steps together
          if (this.stepShownInCurrentTurn) {
            return {
              id: call.id,
              name: call.name,
              response: {
                result: `HOLD: A step is already being taught in this turn. Finish explaining the current step completely aloud first and end your turn — Step ${stepNum} will appear automatically right after.`,
              },
            };
          }

          // Hard sequential lock: NEVER skip ahead out of order
          const expectedStep = this.shownBlueprintSteps.size + 1;
          if (stepNum !== expectedStep) {
            return {
              id: call.id,
              name: call.name,
              response: {
                result: `Out of order: show Step ${expectedStep} next instead of Step ${stepNum}. Never skip steps.`,
              },
            };
          }

          const isFirstStep = this.shownBlueprintSteps.size === 0;
          this.shownBlueprintSteps.add(stepNum);
          this.stepShownInCurrentTurn = true;

          if (this.activePlan) {
            this.activePlan = {
              ...this.activePlan,
              currentStep: Math.max(
                1,
                Math.min(this.activePlan.steps.length, stepNum)
              ),
            };
            this.callbacks.onLessonPlan?.({ ...this.activePlan });
          }

          const queuedAudioMs = this.player.getQueuedAudioMs();
          const delayMs = Math.max(0, queuedAudioMs - 550);
          this.callbacks.onDrawBlocks(
            step.blocks,
            isFirstStep ? this.blueprint.layout : undefined,
            delayMs
          );

          const totalSteps = this.blueprint.steps.length;
          const boardPreview = summarizeBlocksForVoice(step.blocks);
          const nextInstruction =
            stepNum < totalSteps
              ? `Cover every single point in that walkthrough aloud (the WHY, each number and sign play-by-play, and what the new line gives) — do NOT compress it into one sentence. Do NOT call show_planned_step again in this turn; once you finish explaining Step ${stepNum} and end your turn, Step ${stepNum + 1} will appear automatically.`
              : `This is the final step. Deliver the full final explanation and quick check clearly, then briefly invite the student to raise their hand, circle anything on the board, or ask for a practice problem.`;

          return {
            id: call.id,
            name: call.name,
            response: {
              result: `Step ${stepNum} of ${totalSteps} ("${step.label}") is now being drawn on the blackboard: ${boardPreview}. Required teacher walkthrough to teach thoroughly aloud in your consistent, warm teacher voice: ${step.narrationGuide} ${nextInstruction}`,
            },
          };
        }

        if (call.name === "plan_lesson") {
          const rawSteps = Array.isArray(args.steps)
            ? args.steps
                .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
                .map((s) => s.trim().slice(0, 72))
                .slice(0, 8)
            : [];
          if (rawSteps.length > 0) {
            this.activePlan = {
              title:
                typeof args.title === "string" && args.title.trim()
                  ? args.title.trim().slice(0, 60)
                  : "Lesson plan",
              steps: rawSteps,
              currentStep: 0,
            };
            this.callbacks.onLessonPlan?.({ ...this.activePlan });
            return {
              id: call.id,
              name: call.name,
              response: {
                result: `Lesson plan set with ${rawSteps.length} steps. Now teach and draw each step in exact order from Step 1 to Step ${rawSteps.length}.`,
              },
            };
          }
          return {
            id: call.id,
            name: call.name,
            response: { error: "Plan must include at least one step." },
          };
        }

        if (call.name === "clear_blackboard") {
          // Guard: never let Gemini Live accidentally wipe the board and destroy the active
          // Verified Blueprint mid-lesson (e.g. right after Step 1)! Only allow clearing once
          // the blueprint is finished or if no blueprint is active.
          if (
            this.blueprint &&
            this.shownBlueprintSteps.size > 0 &&
            this.shownBlueprintSteps.size < this.blueprint.steps.length
          ) {
            const nextStep = (this.activePlan?.currentStep ?? 0) + 1;
            return {
              id: call.id,
              name: call.name,
              response: {
                result: `Do NOT clear the board mid-lesson. Continue the active blueprint by calling show_planned_step({ stepNumber: ${nextStep} }).`,
              },
            };
          }

          const layout =
            args.layout === "two-column" ? "two-column" : "single";
          this.activePlan = null;
          this.blueprint = null;
          this.shownBlueprintSteps.clear();
          this.clearBlueprintResumeTimer();
          this.lastNudgedStep = 0;
          this.callbacks.onLessonPlan?.(null);
          this.callbacks.onClearBoard(layout);
          return {
            id: call.id,
            name: call.name,
            response: { result: "Blackboard cleared and ready." },
          };
        }

        if (call.name === "draw_on_blackboard") {
          const rawBlocks = Array.isArray(args.blocks)
            ? (args.blocks as Array<Record<string, unknown>>)
            : [];
          const blocks = rawBlocks
            .map((b) => sanitizeMathBlock(b))
            .filter((b): b is MathBlock => b !== null);
          const layout =
            args.layout === "two-column"
              ? "two-column"
              : args.layout === "single"
              ? "single"
              : undefined;

          if (blocks.length > 0) {
            if (this.activePlan) {
              const explicitStep =
                typeof args.stepNumber === "number" && Number.isFinite(args.stepNumber)
                  ? Math.round(args.stepNumber)
                  : null;
              const nextStep = explicitStep
                ? Math.max(1, Math.min(this.activePlan.steps.length, explicitStep))
                : Math.min(this.activePlan.steps.length, this.activePlan.currentStep + 1);
              this.activePlan = {
                ...this.activePlan,
                currentStep: nextStep,
              };
              this.callbacks.onLessonPlan?.({ ...this.activePlan });
            }
            // Sync drawing start with the remaining queued speech buffer (with a 550ms lead)
            // so the pen starts briskly right as her voice arrives at this step.
            const queuedAudioMs = this.player.getQueuedAudioMs();
            const delayMs = Math.max(0, queuedAudioMs - 550);
            this.callbacks.onDrawBlocks(blocks, layout, delayMs);
          }

          return {
            id: call.id,
            name: call.name,
            response: {
              result: `Drew ${blocks.length} block(s) on the blackboard.`,
            },
          };
        }

        if (call.name === "present_practice_choices") {
          const quiz = sanitizePracticeQuiz(args);
          if (quiz) {
            this.callbacks.onPracticeQuiz?.(quiz);
            return {
              id: call.id,
              name: call.name,
              response: {
                result: `Displayed ${quiz.choices.length} choices to the student. Wait for them to pick an option or ask for a hint.`,
              },
            };
          }
          return {
            id: call.id,
            name: call.name,
            response: { error: "Invalid practice choices payload." },
          };
        }

        return {
          id: call.id,
          name: call.name,
          response: { error: `Unknown tool: ${call.name}` },
        };
      });

      this.session.sendToolResponse({ functionResponses: responses });
    }
  }

  public setMicMuted(muted: boolean) {
    this.userMicMuted = muted;
    this.syncMicGate();
    if (muted && this.session && !this.closed) {
      try {
        this.session.sendRealtimeInput({ audioStreamEnd: true });
      } catch {
        // ignore
      }
    }
  }

  /**
   * Classroom Raise Hand: never abruptly cuts the teacher off mid-sentence.
   * If she is currently speaking, queues a polite hand-raise so she finishes her
   * thought, calls on the student ("I see your hand up — what's your question?"),
   * and then opens the mic.
   */
  public setHandRaised(raised: boolean) {
    this.handRaised = raised;
    if (raised) {
      this.clearBlueprintResumeTimer();
      if (this.aiSpeaking) {
        this.pendingHandAck = true;
      }
    } else {
      this.pendingHandAck = false;
      this.handAckTurn = false;
    }
    this.syncMicGate();
  }

  public setSpeakerMuted(muted: boolean) {
    this.player.setMuted(muted);
  }

  /** Exposes the live AI teacher's audio stream for lesson video recording. */
  public getAudioStream(): MediaStream {
    return this.player.getAudioStream();
  }

  public sendText(text: string) {
    if (!this.session || this.closed || !text.trim()) return;
    this.aiTranscriptBuffer = "";
    const trimmed = text.trim();
    // Use sendClientContent with turnComplete: true so typed questions, practice taps,
    // and circled-board prompts ALWAYS trigger an immediate spoken response on Gemini 3.8 Live.
    this.session.sendClientContent({
      turns: [{ role: "user", parts: [{ text: trimmed }] }],
      turnComplete: true,
    });
  }

  /** Send a homework photo or annotated blackboard snapshot ("Circle & Ask") to Gemini Live. */
  public sendBoardSnapshot(jpegBase64: string, prompt?: string) {
    if (!this.session || this.closed) return;
    const mimeMatch = jpegBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
    const mimeType = mimeMatch?.[1] ?? "image/jpeg";
    const clean = jpegBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");

    if (prompt?.trim()) {
      this.aiTranscriptBuffer = "";
      // Send image + text together in the same multimodal sendClientContent turn so
      // Gemini 3.8 Live is guaranteed to see the photo/snapshot when answering.
      this.session.sendClientContent({
        turns: [
          {
            role: "user",
            parts: [
              { inlineData: { mimeType, data: clean } },
              { text: prompt.trim() },
            ],
          },
        ],
        turnComplete: true,
      });
      return;
    }

    this.session.sendRealtimeInput({
      video: {
        data: clean,
        mimeType,
      },
    });
  }

  public disconnect() {
    this.closed = true;
    this.activePlan = null;
    this.blueprint = null;
    this.shownBlueprintSteps.clear();
    this.clearBlueprintResumeTimer();
    this.lastNudgedStep = 0;
    this.stepShownInCurrentTurn = false;
    this.clearBlueprintResumeTimer();
    this.lastNudgedStep = 0;
    this.callbacks.onLessonPlan?.(null);
    this.reconnecting = false;
    this.pendingGoAwayReconnect = false;
    this.resumptionHandle = null;
    this.recorderStarted = false;
    this.recorder.stop();
    this.player.destroy();
    try {
      this.session?.close();
    } catch {
      // ignore
    }
    this.session = null;
    this.callbacks.onStateChange("idle");
  }
}
