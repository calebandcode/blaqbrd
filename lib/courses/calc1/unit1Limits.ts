import { CourseLesson } from "../types";

export const CALC1_UNIT1_LIMITS: CourseLesson[] = [
  {
    id: "calc1-limit-factoring",
    unitId: "limits",
    title: "0/0 Limits by Factoring",
    problem: "Find lim (x → 3) of (x^2 - 9) / (x - 3)",
    summary: "Test direct substitution, spot the 0/0 hole, factor & cancel, then evaluate.",
    keywords: [
      "limit",
      "lim",
      "factor",
      "factoring",
      "0/0",
      "indeterminate",
      "hole",
      "removable",
      "difference of squares",
      "rational limit",
    ],
    blueprint: {
      title: "0/0 Limit by Factoring",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the given limit",
          narrationGuide:
            "We want to evaluate the limit as x approaches 3 of x squared minus 9 over x minus 3. With any algebraic limit, our first move is always to test direct substitution to see what happens at x equals 3.",
          blocks: [
            {
              type: "fraction",
              col: "header",
              prefix: "lim (x → 3)",
              numerator: "x^2 - 9",
              denominator: "x - 3",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Test direct substitution",
          narrationGuide:
            "Let's plug x equals 3 into the numerator and denominator. On top, 3 squared minus 9 is 9 minus 9, which equals 0. On the bottom, 3 minus 3 is also 0. Getting 0 over 0 is an indeterminate form — it means there is a hidden common factor causing a hole, so we should factor and simplify.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "x = 3 →",
              numerator: "3^2 - 9",
              denominator: "3 - 3",
              suffix: "= 0/0",
              color: "yellow",
            },
            {
              type: "note",
              col: "note",
              text: "0/0 → Factor & cancel",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Factor the numerator",
          narrationGuide:
            "Notice that x squared minus 9 is a difference of two squares: x squared minus 3 squared. Using a squared minus b squared equals a minus b times a plus b, the numerator factors cleanly into x minus 3 times x plus 3.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "lim (x → 3)",
              numerator: "(x - 3)(x + 3)",
              denominator: "x - 3",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "a^2 - b^2 = (a - b)(a + b)",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Cancel the common factor (x - 3)",
          narrationGuide:
            "Since x is approaching 3 without actually equaling 3, x minus 3 is non-zero, so we can safely cancel x minus 3 from the numerator and denominator. That removes the 0 over 0 hole and leaves the simple limit as x approaches 3 of x plus 3.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "lim (x → 3) (x + 3)",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "Cancel (x - 3)",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Substitute x = 3",
          narrationGuide:
            "Now direct substitution works cleanly with no zero in the denominator. Replace x with 3 to get 3 plus 3.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "= 3 + 3",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 6,
          label: "Box the final limit",
          narrationGuide:
            "3 plus 3 equals 6. So the limit as x approaches 3 of x squared minus 9 over x minus 3 is 6. Even though the function has a hole at x equals 3, the graph heads smoothly toward y equals 6 from both sides.",
          blocks: [
            {
              type: "answer",
              col: "center",
              text: "lim = 6",
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    id: "calc1-limit-conjugate",
    unitId: "limits",
    title: "Radical Limits with Conjugates",
    problem: "Find lim (x → 4) of (√x - 2) / (x - 4)",
    summary: "Multiply top and bottom by the conjugate to eliminate a 0/0 square root.",
    keywords: [
      "conjugate",
      "radical",
      "square root",
      "sqrt",
      "rationalize",
      "limit",
      "lim",
      "0/0",
    ],
    blueprint: {
      title: "Radical Limit Using Conjugate",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the radical limit",
          narrationGuide:
            "We are finding the limit as x approaches 4 of square root of x minus 2 over x minus 4. Just like always, let's check direct substitution first.",
          blocks: [
            {
              type: "fraction",
              col: "header",
              prefix: "lim (x → 4)",
              numerator: "√x - 2",
              denominator: "x - 4",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Check 0/0 and pick the conjugate",
          narrationGuide:
            "Plugging in x equals 4 gives square root of 4 minus 2, which is 2 minus 2 equals 0, over 4 minus 4 equals 0. Whenever you see 0 over 0 with a square root, multiply numerator and denominator by its conjugate: flip the minus sign to a plus sign to get square root of x plus 2.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "x = 4 →",
              numerator: "√4 - 2",
              denominator: "4 - 4",
              suffix: "= 0/0",
              color: "yellow",
            },
            {
              type: "note",
              col: "note",
              text: "Conjugate: √x + 2",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Multiply top and bottom by (√x + 2)",
          narrationGuide:
            "Multiply both top and bottom by square root of x plus 2. In the numerator we will expand the product, but keep the denominator factored as x minus 4 times square root of x plus 2 so we can spot the cancellation.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "lim (x → 4)",
              numerator: "(√x - 2)(√x + 2)",
              denominator: "(x - 4)(√x + 2)",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Expand the numerator using difference of squares",
          narrationGuide:
            "In the numerator, a minus b times a plus b equals a squared minus b squared. Square root of x squared is x, and 2 squared is 4, so the numerator simplifies cleanly to x minus 4.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "lim (x → 4)",
              numerator: "x - 4",
              denominator: "(x - 4)(√x + 2)",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "(√x)^2 - 2^2 = x - 4",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Cancel (x - 4) and substitute x = 4",
          narrationGuide:
            "Now cancel the common factor x minus 4 from top and bottom, leaving 1 in the numerator over square root of x plus 2. Next substitute x equals 4: square root of 4 is 2, so the denominator becomes 2 plus 2.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "lim (x → 4)",
              numerator: "1",
              denominator: "√x + 2",
              suffix: "= 1 / (2 + 2)",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 6,
          label: "Box the final answer",
          narrationGuide:
            "2 plus 2 is 4, so our final limit is 1 over 4. Multiplying by the conjugate cleared the radical and revealed the exact factor we needed to cancel.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "lim =",
              numerator: "1",
              denominator: "4",
              boxed: true,
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    id: "calc1-limit-infinity",
    unitId: "limits",
    title: "Limits at Infinity",
    problem: "Find lim (x → ∞) of (3x^2 + 5x - 1) / (2x^2 - 7)",
    summary: "Divide by the highest power of x in the denominator to find the horizontal asymptote.",
    keywords: [
      "infinity",
      "horizontal asymptote",
      "asymptote",
      "end behavior",
      "highest power",
      "limit",
      "lim",
      "rational",
    ],
    blueprint: {
      title: "Limit at Infinity (Rational Function)",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the limit at infinity",
          narrationGuide:
            "We want the limit as x goes to infinity of 3x squared plus 5x minus 1 over 2x squared minus 7. Because x grows without bound, both top and bottom go to infinity, so we divide every term by the highest power of x in the denominator.",
          blocks: [
            {
              type: "fraction",
              col: "header",
              prefix: "lim (x → ∞)",
              numerator: "3x^2 + 5x - 1",
              denominator: "2x^2 - 7",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "Divide all terms by x^2",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Divide numerator and denominator by x^2",
          narrationGuide:
            "The highest power in the denominator is x squared. Let's divide every single term on top and bottom by x squared so we can see which terms survive as x gets huge.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "lim (x → ∞)",
              numerator: "3x^2/x^2 + 5x/x^2 - 1/x^2",
              denominator: "2x^2/x^2 - 7/x^2",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Simplify each fraction term",
          narrationGuide:
            "Simplifying each term: 3x squared over x squared is 3; 5x over x squared is 5 over x; and negative 1 over x squared stays negative 1 over x squared. In the denominator, 2x squared over x squared is 2, minus 7 over x squared.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "lim (x → ∞)",
              numerator: "3 + 5/x - 1/x^2",
              denominator: "2 - 7/x^2",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "c / x^n → 0 as x → ∞",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Send x to infinity",
          narrationGuide:
            "As x approaches infinity, any constant divided by a positive power of x shrinks straight to 0. So 5 over x goes to 0, 1 over x squared goes to 0, and 7 over x squared goes to 0, leaving 3 plus 0 minus 0 over 2 minus 0.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "=",
              numerator: "3 + 0 - 0",
              denominator: "2 - 0",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Box the final limit",
          narrationGuide:
            "That simplifies cleanly to 3 over 2. Notice this matches the leading-coefficient shortcut when numerator and denominator have the same degree: 3 over 2, which also means y equals 3 halves is the horizontal asymptote.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "lim =",
              numerator: "3",
              denominator: "2",
              boxed: true,
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    id: "calc1-limit-trig",
    unitId: "limits",
    title: "Special Trigonometric Limits",
    problem: "Find lim (x → 0) of sin(5x) / (2x)",
    summary: "Rescale the denominator to match the inside of sin(u) and apply lim sin(u)/u = 1.",
    keywords: [
      "trig limit",
      "sin(x)/x",
      "sin",
      "trigonometric",
      "special limit",
      "limit",
      "lim",
      "x -> 0",
    ],
    blueprint: {
      title: "Special Trigonometric Limit",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the trig limit and identity",
          narrationGuide:
            "We need the limit as x approaches 0 of sine of 5x divided by 2x. Direct substitution gives sine of 0 over 0, which is 0 over 0. Our key Calculus I identity here is that the limit as u approaches 0 of sine of u over u equals 1.",
          blocks: [
            {
              type: "fraction",
              col: "header",
              prefix: "lim (x → 0)",
              numerator: "sin(5x)",
              denominator: "2x",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "lim (u→0) sin(u)/u = 1",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Pull out the constant 1/2",
          narrationGuide:
            "First, pull the 2 in the denominator out in front as a constant factor of 1 half. That isolates sine of 5x over x inside the limit.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "= (1/2) · lim (x → 0)",
              numerator: "sin(5x)",
              denominator: "x",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Match the 5x inside sin(5x)",
          narrationGuide:
            "To use our identity, the denominator must match the exact angle 5x inside sine. Multiply both numerator and denominator by 5, and pull the top 5 out in front with the 1 half to get 5 over 2.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "= (5/2) · lim (x → 0)",
              numerator: "sin(5x)",
              denominator: "5x",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "Let u = 5x; as x→0, u→0",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Apply the special trig limit",
          narrationGuide:
            "Now let u equal 5x. As x approaches 0, u also approaches 0, so the limit of sine of 5x over 5x equals 1. That leaves 5 over 2 times 1.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "= (5/2) · 1",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Box the final answer",
          narrationGuide:
            "5 halves times 1 is simply 5 over 2. Always make sure the angle inside sine matches the denominator before applying the identity.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "lim =",
              numerator: "5",
              denominator: "2",
              boxed: true,
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    id: "calc1-continuity-piecewise",
    unitId: "limits",
    title: "Continuity of Piecewise Functions",
    problem: "Find k so f(x) = x^2 + k (x < 2), 3x - 1 (x ≥ 2) is continuous at x = 2",
    summary: "Set the left-hand limit equal to the right-hand limit at the boundary point.",
    keywords: [
      "continuous",
      "continuity",
      "piecewise",
      "find k",
      "find c",
      "left hand limit",
      "right hand limit",
      "one-sided",
    ],
    blueprint: {
      title: "Continuity of a Piecewise Function",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the piecewise function & rule",
          narrationGuide:
            "We want to choose the constant k so that our piecewise function is continuous at x equals 2. For continuity at a boundary point, the left-hand limit, the right-hand limit, and the function value f of 2 must all be equal.",
          blocks: [
            {
              type: "equation",
              col: "header",
              text: "f(x) = x^2 + k (x < 2) | 3x - 1 (x ≥ 2)",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "lim(x→2-) = lim(x→2+) = f(2)",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Compute the left-hand limit (x → 2-)",
          narrationGuide:
            "For values of x slightly less than 2, we use the first piece, x squared plus k. Substituting x equals 2 gives 2 squared plus k, which is 4 plus k.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "lim (x → 2-) f(x) = 2^2 + k = 4 + k",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Compute the right-hand limit (x → 2+)",
          narrationGuide:
            "For values of x greater than or equal to 2, we use the second piece, 3x minus 1. Substituting x equals 2 gives 3 times 2 minus 1, which is 6 minus 1 equals 5. Notice f of 2 also equals 5.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "lim (x → 2+) f(x) = 3(2) - 1 = 5",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Set left and right limits equal",
          narrationGuide:
            "To make the two pieces connect smoothly with no jump at x equals 2, set the left-hand limit equal to the right-hand limit: 4 plus k equals 5.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "4 + k = 5",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Subtract 4 from both sides",
          narrationGuide:
            "Isolate k by subtracting 4 from both sides: on the left, 4 minus 4 cancels to zero; on the right, 5 minus 4 equals 1.",
          blocks: [
            {
              type: "stackedCancel",
              col: "center",
              leftTerm: "k",
              topSign: "+",
              topNum: "4",
              rhs: "5",
              botSign: "-",
              botNum: "4",
            },
          ],
        },
        {
          stepNumber: 6,
          label: "Box the final value of k",
          narrationGuide:
            "We get k equals 1. Quick check: when k is 1, the left piece at x equals 2 is 2 squared plus 1 equals 5, which matches the right piece 5 exactly. Continuity verified.",
          blocks: [
            {
              type: "answer",
              col: "center",
              text: "k = 1",
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
];
