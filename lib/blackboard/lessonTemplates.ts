import { VerifiedLessonBlueprint } from "./blueprint";
import { getCalc1LessonById, matchCalc1Lessons } from "@/lib/courses/calc1";

/**
 * Universal 4-Stage Class Arc modeled on The Organic Chemistry Tutor & Sal Khan.
 * Used by /api/plan-lesson so every problem follows a complete, unhurried teaching flow
 * without skipping intermediate operations or turning the chalk into walls of text.
 */
export const UNIVERSAL_CLASS_ARC = `GOLD-STANDARD 4-STAGE CLASS ARC (FOLLOW THIS FOR EVERY LESSON):
1. STAGE 1 — FRAME & GIVENS (Step 1):
   - Write the exact given problem, equation, or matrices cleanly at the top (col="header").
   - Spoken narrationGuide: State the problem type and our clear game plan in 1-2 crisp sentences (zero fluff).
2. STAGE 2 — STRATEGY / RULE SETUP (when a formula, theorem, or rule applies):
   - Put the rule cleanly in the right-hand cyan scratchpad (type="note", col="note", boxed=true).
   - Spoken narrationGuide: Explain WHY this rule applies before plugging anything in.
3. STAGE 3 — PLAY-BY-PLAY OPERATION -> RESULT MICRO-STEPS (the core teaching loop):
   - NEVER jump straight from one equation to the simplified answer without showing the operation!
   - Show the operation line first (e.g. "5x - 2x - 9 = 2x - 2x + 15", stackedCancel for adding/subtracting constants, divide with cancel for division, "3A = 3 [...]" before the evaluated matrix, or explicit Chain/Power Rule substitution before simplifying), then the clean simplified line.
   - Spoken narrationGuide (3-BEAT RHYTHM — WHY -> PLAY-BY-PLAY HOW -> RESULT):
     * WHY: Give the strategic reason for this move (e.g., "subtract the smaller x-term 2x so x stays positive", or "multiply by -2 and add so we avoid sign mistakes").
     * PLAY-BY-PLAY HOW: Walk through EVERY SINGLE number, entry, position, and sign aloud ("3 times 5 is 15, 3 times negative 2 is negative 6..."). Never hand-wave a calculation into one vague sentence!
     * RESULT: Read the resulting line clearly and bridge naturally into the next move.
4. STAGE 4 — BOX & SANITY-CHECK (Final Step):
   - Finish with a red-boxed final answer (type="answer", or boxed=true + boxColor="red" on fraction/matrix) — never duplicate the exact same unboxed line right before the red box.
   - Spoken narrationGuide: State the final answer clearly, include a quick 1-sentence sanity check aloud when helpful (e.g., plugging x back in), and wrap up warmly.`;

export interface GoldStandardTemplateExample {
  category: string;
  studentPrompt: string;
  blueprint: VerifiedLessonBlueprint;
}

/**
 * Typed, verified few-shot examples spanning Algebra, Calculus, and Matrix Operations.
 * Edit or extend these templates to tune blaqbrd's teaching style across all subjects.
 */
export const GOLD_STANDARD_TEMPLATES: GoldStandardTemplateExample[] = [
  {
    category: "Linear Algebra (Operation -> Result on both sides)",
    studentPrompt: "Solve 5x - 9 = 2x + 15",
    blueprint: {
      title: "Solving a Linear Equation",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the given equation",
          narrationGuide:
            "We are solving the linear equation 5x minus 9 equals 2x plus 15. Notice we have x terms on both sides and plain numbers on both sides, so our game plan is to collect all x terms on the left and all constants on the right.",
          blocks: [
            { type: "equation", col: "header", text: "5x - 9 = 2x + 15", color: "white" },
          ],
        },
        {
          stepNumber: 2,
          label: "Subtract 2x from both sides",
          narrationGuide:
            "Why: Between 5x and 2x, subtracting the smaller term 2x moves x to the left while keeping its coefficient positive, which helps avoid sign mistakes. How: Subtract 2x from the left to get 5x minus 2x minus 9, and subtract 2x from the right to get 2x minus 2x plus 15 so the equation stays balanced.",
          blocks: [
            { type: "equation", col: "center", text: "5x - 2x - 9 = 2x - 2x + 15", color: "white" },
            { type: "note", col: "note", text: "Move x left (-2x)", color: "cyan", boxed: false },
          ],
        },
        {
          stepNumber: 3,
          label: "Combine like x terms",
          narrationGuide:
            "Now let's simplify both sides. On the left, 5x minus 2x gives 3x, and we bring down the minus 9. On the right, 2x minus 2x cancels out to zero, leaving just 15. So our equation simplifies to 3x minus 9 equals 15.",
          blocks: [
            { type: "equation", col: "center", text: "3x - 9 = 15", color: "white" },
          ],
        },
        {
          stepNumber: 4,
          label: "Add 9 to both sides",
          narrationGuide:
            "Why: We want the 3x term completely by itself, so we undo subtracting 9 by doing the opposite operation — adding 9 to both sides. How: On the left, negative 9 plus 9 cancels straight to zero. On the right, we add 15 plus 9.",
          blocks: [
            {
              type: "stackedCancel",
              col: "center",
              leftTerm: "3x",
              topSign: "-",
              topNum: "9",
              rhs: "15",
              botSign: "+",
              botNum: "9",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Simplify to 3x = 24",
          narrationGuide:
            "After cancelling the nines on the left, only 3x remains. On the right, 15 plus 9 equals 24. That gives us the clean one-step equation 3x equals 24.",
          blocks: [
            { type: "equation", col: "center", text: "3x = 24", color: "white" },
          ],
        },
        {
          stepNumber: 6,
          label: "Divide both sides by 3",
          narrationGuide:
            "Why: 3x means 3 times x, so to isolate x we do the opposite operation and divide both sides by 3. How: On the left, 3 divided by 3 cancels to 1, leaving just x. On the right, we compute 24 divided by 3.",
          blocks: [
            {
              type: "divide",
              col: "center",
              lhsNum: "3x",
              lhsDen: "3",
              rhsNum: "24",
              rhsDen: "3",
              cancel: "3",
            },
          ],
        },
        {
          stepNumber: 7,
          label: "Final answer and quick check",
          narrationGuide:
            "24 divided by 3 is 8, so our final answer is x equals 8. Quick mental check: on the left, 5 times 8 is 40 minus 9 equals 31; on the right, 2 times 8 is 16 plus 15 also equals 31. Both sides match, so x equals 8 is verified.",
          blocks: [
            { type: "answer", col: "center", text: "x = 8", boxColor: "red" },
          ],
        },
      ],
    },
  },
  {
    category: "Calculus (Atomic Step-by-Step Differentiation — 1 Operation Per Step, ZERO Joining)",
    studentPrompt: "Differentiate f(x) = 3x^4 - 5x^2 + 6/x - 8",
    blueprint: {
      title: "Step-by-Step Differentiation (Power Rule)",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the given function and Power Rule",
          narrationGuide:
            "We want to differentiate f of x equals 3x to the fourth minus 5x squared plus 6 over x minus 8. Our main tool is the Power Rule: bring the exponent down in front and subtract 1 from the exponent. First, let's get every term into clean x-to-a-power form.",
          blocks: [
            { type: "equation", col: "header", text: "f(x) = 3x^4 - 5x^2 + 6/x - 8", color: "white" },
            { type: "note", col: "note", text: "d/dx[x^n] = n·x^{n-1}", color: "cyan", boxed: true },
          ],
        },
        {
          stepNumber: 2,
          label: "Rewrite 6/x using a negative exponent",
          narrationGuide:
            "Before taking any derivative, rewrite 6 over x as 6 times x to the negative 1 so every term is ready for the Power Rule. Notice we have not differentiated yet — this is still f of x.",
          blocks: [
            { type: "equation", col: "center", text: "f(x) = 3x^4 - 5x^2 + 6x^{-1} - 8", color: "white" },
            { type: "note", col: "note", text: "1/x = x^{-1}", color: "yellow", boxed: false },
          ],
        },
        {
          stepNumber: 3,
          label: "Apply Power Rule to every term",
          narrationGuide:
            "Now apply the Power Rule to each term one by one without doing mental multiplication yet. For 3x to the fourth, bring down 4 and subtract 1 from 4. For minus 5x squared, bring down 2 and subtract 1 from 2. For 6x to the negative 1, bring down negative 1 and subtract 1 from negative 1. And the derivative of the constant 8 is 0.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "f'(x) = 3(4)x^{4-1} - 5(2)x^{2-1} + 6(-1)x^{-1-1} - 0",
              color: "white",
            },
            { type: "note", col: "note", text: "d/dx[8] = 0", color: "yellow", boxed: false },
          ],
        },
        {
          stepNumber: 4,
          label: "Simplify each exponent",
          narrationGuide:
            "Let's simplify the exponents carefully: 4 minus 1 is 3; 2 minus 1 is 1; and negative 1 minus 1 is negative 2. Drop the minus 0 at the end.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "f'(x) = 3(4)x^3 - 5(2)x^1 + 6(-1)x^{-2}",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Multiply the coefficients",
          narrationGuide:
            "Now multiply every coefficient: 3 times 4 is 12x cubed; minus 5 times 2 is minus 10x; and plus 6 times negative 1 is minus 6x to the negative 2.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "f'(x) = 12x^3 - 10x - 6x^{-2}",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 6,
          label: "Rewrite with positive exponents",
          narrationGuide:
            "Finally, move x to the negative 2 down into the denominator as x squared so our final answer has only positive exponents: f prime of x equals 12x cubed minus 10x minus 6 over x squared.",
          blocks: [
            {
              type: "answer",
              col: "center",
              text: "f'(x) = 12x^3 - 10x - 6/x^2",
              boxColor: "red",
            },
            { type: "note", col: "note", text: "x^{-2} = 1/x^2", color: "yellow", boxed: false },
          ],
        },
      ],
    },
  },
  {
    category: "Calculus (Rule Setup -> Explicit Substitution -> Stacked Fraction Answer)",
    studentPrompt: "Differentiate y = (x^2 + 2)^{2/3}",
    blueprint: {
      title: "Chain Rule Differentiation",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write problem and Chain Rule",
          narrationGuide:
            "We need to differentiate y equals x squared plus 2 raised to the two-thirds power. Because we have an inner function, x squared plus 2, tucked inside an outer power of two-thirds, we will use the Chain Rule together with the Power Rule.",
          blocks: [
            { type: "equation", col: "header", text: "y = (x^2 + 2)^{2/3}", color: "white" },
            { type: "note", col: "note", text: "d/dx[u^n] = n·u^{n-1}·u'", color: "cyan", boxed: true },
          ],
        },
        {
          stepNumber: 2,
          label: "Apply Power and Chain Rule",
          narrationGuide:
            "First, bring the exponent two-thirds down in front, keep the inside x squared plus 2 completely unchanged, and subtract 1 from the exponent to get two-thirds minus 1. Then, by the Chain Rule, multiply by the derivative of the inside, d/dx of x squared plus 2.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "dy/dx =",
              numerator: "2",
              denominator: "3",
              suffix: "(x^2 + 2)^{2/3 - 1} · d/dx(x^2 + 2)",
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Simplify exponent and inner derivative",
          narrationGuide:
            "Let's evaluate both pieces carefully. For the exponent, two-thirds minus 1 is two-thirds minus three-thirds, which gives negative one-third. For the inner derivative, the derivative of x squared is 2x and the derivative of the constant 2 is 0, so we multiply by 2x.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "dy/dx =",
              numerator: "2",
              denominator: "3",
              suffix: "(x^2 + 2)^{-1/3} · (2x)",
            },
            { type: "note", col: "note", text: "2/3 - 3/3 = -1/3", color: "yellow", boxed: false },
          ],
        },
        {
          stepNumber: 4,
          label: "Multiply the coefficients",
          narrationGuide:
            "Next, multiply the numerator 2 by 2x to get 4x in the numerator, while 3 stays in the denominator. That gives 4x over 3 times x squared plus 2 to the negative one-third.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "dy/dx =",
              numerator: "4x",
              denominator: "3",
              suffix: "(x^2 + 2)^{-1/3}",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Rewrite with positive exponent",
          narrationGuide:
            "Finally, to write our answer cleanly with a positive exponent, move x squared plus 2 to the negative one-third down into the denominator where the exponent becomes positive one-third. Our final derivative is 4x over 3 times x squared plus 2 to the one-third.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "dy/dx =",
              numerator: "4x",
              denominator: "3(x^2 + 2)^{1/3}",
              boxed: true,
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    category: "Matrix Operations (Play-by-Play Entry-by-Entry Walkthrough)",
    studentPrompt: "Given A = [[5, -2], [7, 3]] and B = [[-4, 6], [-2, 9]], find 3A - 2B",
    blueprint: {
      title: "Scalar Multiplication & Matrix Subtraction",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write given matrices A and B",
          narrationGuide:
            "We are given two 2-by-2 matrices A and B, and we want to find 3A minus 2B. Since both matrices have the same 2-by-2 dimensions, we can scale each matrix first and then combine their matching entries.",
          blocks: [
            {
              type: "matrix",
              col: "header",
              prefix: "A =",
              brackets: "square",
              rows: [["5", "-2"], ["7", "3"]],
            },
            {
              type: "matrix",
              col: "header",
              prefix: "B =",
              brackets: "square",
              rows: [["-4", "6"], ["-2", "9"]],
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Set up scalar multiplication 3A",
          narrationGuide:
            "First let's find 3A. To multiply a matrix by the scalar 3, we multiply every single entry inside matrix A by 3.",
          blocks: [
            {
              type: "matrix",
              col: "center",
              prefix: "3A = 3",
              brackets: "square",
              rows: [["5", "-2"], ["7", "3"]],
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Compute every entry of 3A",
          narrationGuide:
            "Let's go entry by entry. Top-left: 3 times 5 is 15. Top-right: 3 times negative 2 is negative 6. Bottom-left: 3 times 7 is 21. Bottom-right: 3 times 3 is 9. So 3A is 15, negative 6 in row one, and 21, 9 in row two.",
          blocks: [
            {
              type: "matrix",
              col: "center",
              prefix: "3A =",
              brackets: "square",
              rows: [["15", "-6"], ["21", "9"]],
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Compute -2B so we can add",
          narrationGuide:
            "Strategic tip: instead of finding 2B and subtracting, it is much cleaner to multiply B by negative 2 and then add, so we avoid sign slips. Entry by entry: negative 2 times negative 4 is positive 8; negative 2 times 6 is negative 12; negative 2 times negative 2 is positive 4; and negative 2 times 9 is negative 18.",
          blocks: [
            {
              type: "matrix",
              col: "center",
              prefix: "-2B =",
              brackets: "square",
              rows: [["8", "-12"], ["4", "-18"]],
            },
            { type: "note", col: "note", text: "3A - 2B = 3A + (-2B)", color: "yellow", boxed: false },
          ],
        },
        {
          stepNumber: 5,
          label: "Add corresponding entries for 3A - 2B",
          narrationGuide:
            "Now add matching positions in 3A and negative 2B. First row, first column: 15 plus 8 is 23. First row, second column: negative 6 plus negative 12 is negative 18. Second row, first column: 21 plus 4 is 25. Second row, second column: 9 plus negative 18 is negative 9. That gives our final boxed matrix.",
          blocks: [
            {
              type: "matrix",
              col: "center",
              prefix: "3A - 2B =",
              brackets: "square",
              rows: [["23", "-18"], ["25", "-9"]],
              boxed: true,
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
];

export function formatGoldStandardTemplatesForPrompt(): string {
  const examplesBlock = GOLD_STANDARD_TEMPLATES.map(
    (ex, idx) =>
      `EXAMPLE ${idx + 1} (${ex.category}):\nStudent prompt: "${ex.studentPrompt}"\nOutput JSON:\n${JSON.stringify(ex.blueprint)}`
  ).join("\n\n");

  return `\n\n${UNIVERSAL_CLASS_ARC}\n\nGOLD-STANDARD WORKED EXAMPLES (MIRROR THIS EXACT GRANULARITY, VISUAL DISCIPLINE, AND PLAY-BY-PLAY VOICE DEPTH FOR ANY TOPIC):\n\n${examplesBlock}`;
}

/**
 * Selects the leanest, most relevant few-shot examples for a request:
 * - If the student's prompt matches our verified Calculus I library, sends ONLY the universal arc
 *   + up to 2 matched Calculus I blueprints (cuts ~3,500 redundant tokens and speeds up planning!).
 * - Otherwise sends the generic gold-standard examples.
 */
export function formatTemplatesForRequest(
  prompt: string,
  hasImage = false
): {
  promptSection: string;
  matchedTitles: string[];
} {
  let matched = matchCalc1Lessons(prompt, 2);

  if (matched.length === 0 && hasImage) {
    const fallbackIds = ["calc1-limit-factoring", "calc1-quotient-rule"];
    matched = fallbackIds
      .map((id) => getCalc1LessonById(id))
      .filter((l): l is NonNullable<typeof l> => Boolean(l));
  }

  if (matched.length > 0) {
    const examplesBlock = matched
      .map(
        (lesson, idx) =>
          `MATCHED CALCULUS I BLUEPRINT ${idx + 1} (${lesson.title}):\nWorked problem: "${lesson.problem}"\nVerified JSON:\n${JSON.stringify(lesson.blueprint)}`
      )
      .join("\n\n");

    return {
      matchedTitles: matched.map((l) => l.title),
      promptSection: `\n\n${UNIVERSAL_CLASS_ARC}\n\nTOPIC-MATCHED VERIFIED CALCULUS I BLUEPRINTS (FOLLOW THIS EXACT ATOMIC 1-OPERATION-PER-STEP GRANULARITY, CYAN RULE BOXES, AND VISUAL BLOCK VOCABULARY):\n\n${examplesBlock}`,
    };
  }

  return {
    matchedTitles: [],
    promptSection: formatGoldStandardTemplatesForPrompt(),
  };
}

/**
 * Concrete voice-delivery contrast injected into Gemini Live's system prompt
 * so it never compresses rich blueprint walkthroughs into rushed 1-line summaries.
 */
export const LIVE_DELIVERY_STANDARD = `VOICE DELIVERY STANDARD (PLAY-BY-PLAY, NEVER RUSHED):
- BAD (rushed summary — NEVER do this): "Subtracting 2x gives 3x minus 9 equals 15. Next step..."
- GOOD (master teacher — ALWAYS do this): "Between 5x and 2x, subtracting the smaller term 2x moves all our x's to the left while keeping x positive. On the left, 5x minus 2x gives 3x and we bring down the minus 9; on the right, 2x minus 2x cancels to zero, leaving 15. So we now have 3x minus 9 equals 15."
- BAD (hand-waving a matrix): "Multiplying A by 3 gives 15, negative 6, 21, 9."
- GOOD (play-by-play): "Let's multiply every entry by 3 one by one: 3 times 5 is 15, 3 times negative 2 is negative 6, 3 times 7 is 21, and 3 times 3 is 9."`;
