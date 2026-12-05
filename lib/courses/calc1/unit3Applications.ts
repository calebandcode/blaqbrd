import { CourseLesson } from "../types";

export const CALC1_UNIT3_APPLICATIONS: CourseLesson[] = [
  {
    id: "calc1-tangent-line",
    unitId: "applications",
    title: "Equation of the Tangent Line",
    problem: "Find the tangent line to f(x) = x^3 - 2x + 1 at x = 2",
    summary: "Find the point (x_0, y_0), compute slope m = f'(x_0), then plug into point-slope form.",
    keywords: [
      "tangent line",
      "equation of tangent",
      "slope of tangent",
      "point-slope",
      "linearization",
      "derivative at",
    ],
    blueprint: {
      title: "Equation of a Tangent Line",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the function and tangent formula",
          narrationGuide:
            "We want the equation of the tangent line to f of x equals x cubed minus 2x plus 1 at x equals 2. To write any line, we need two things: a point x_0 comma y_0 on the curve, and the slope m from the derivative at x equals 2.",
          blocks: [
            {
              type: "equation",
              col: "header",
              text: "f(x) = x^3 - 2x + 1  at  x = 2",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "y - y_0 = m(x - x_0)",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Find the y-coordinate at x = 2",
          narrationGuide:
            "First plug x equals 2 into the original function to get the point of tangency. 2 cubed is 8, minus 2 times 2 which is 4, plus 1 gives 8 minus 4 plus 1 equals 5. So our point is 2 comma 5.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "f(2) = 2^3 - 2(2) + 1 = 8 - 4 + 1 = 5",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "Point: (2, 5)",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Differentiate to find f'(x)",
          narrationGuide:
            "Next differentiate f of x using the Power Rule. The derivative of x cubed is 3x squared, the derivative of minus 2x is minus 2, and the constant 1 drops to 0.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "f'(x) = 3x^2 - 2",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Evaluate slope m = f'(2)",
          narrationGuide:
            "Plug x equals 2 into f prime to get the tangent slope m. 2 squared is 4, times 3 is 12, minus 2 gives 10. So our slope is m equals 10.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "m = f'(2) = 3(2)^2 - 2 = 12 - 2 = 10",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Plug point and slope into point-slope form",
          narrationGuide:
            "Substitute x_0 equals 2, y_0 equals 5, and m equals 10 into point-slope form: y minus 5 equals 10 times x minus 2. Distribute 10 to get y minus 5 equals 10x minus 20.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "y - 5 = 10(x - 2)  →  y - 5 = 10x - 20",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 6,
          label: "Solve for y and box the tangent line",
          narrationGuide:
            "Add 5 to both sides: negative 20 plus 5 is negative 15. Our tangent line is y equals 10x minus 15. Quick check: at x equals 2, 10 times 2 minus 15 is 5, matching our point 2 comma 5.",
          blocks: [
            {
              type: "answer",
              col: "center",
              text: "y = 10x - 15",
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    id: "calc1-lhopital",
    unitId: "applications",
    title: "L'Hôpital's Rule (0/0 Form)",
    problem: "Find lim (x → 0) of (e^{2x} - 1) / x",
    summary: "Verify the 0/0 indeterminate form, differentiate top and bottom separately, then evaluate.",
    keywords: [
      "l'hopital",
      "lhopital",
      "l'hospital",
      "indeterminate",
      "0/0",
      "infinity/infinity",
      "e^x",
      "limit",
    ],
    blueprint: {
      title: "L'Hôpital's Rule (0/0 Limit)",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the limit and L'Hôpital's Rule",
          narrationGuide:
            "We want the limit as x approaches 0 of e to the 2x minus 1 over x. Whenever a limit gives 0 over 0 or infinity over infinity, L'Hôpital's Rule lets us differentiate the numerator and denominator separately.",
          blocks: [
            {
              type: "fraction",
              col: "header",
              prefix: "lim (x → 0)",
              numerator: "e^{2x} - 1",
              denominator: "x",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "0/0 → lim f'(x)/g'(x)",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Verify the 0/0 indeterminate form",
          narrationGuide:
            "Always verify the indeterminate form first — never apply L'Hôpital blindly! At x equals 0, e to the 0 is 1, so the numerator is 1 minus 1 equals 0, and the denominator is 0. Since we have 0 over 0, L'Hôpital's Rule is legal here.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "x = 0 →",
              numerator: "e^0 - 1",
              denominator: "0",
              suffix: "= 0/0 ✓",
              color: "yellow",
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Differentiate numerator and denominator separately",
          narrationGuide:
            "Careful: do NOT use the Quotient Rule! Differentiate top and bottom independently. On top, the derivative of e to the 2x is 2e to the 2x by the Chain Rule, and minus 1 goes to 0. On the bottom, the derivative of x is simply 1.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "= lim (x → 0)",
              numerator: "2e^{2x}",
              denominator: "1",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "NOT Quotient Rule!",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Substitute x = 0",
          narrationGuide:
            "Now plug in x equals 0. 2 times e to the 0 is 2 times 1.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "= 2 · e^0 = 2 · 1",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Box the final limit",
          narrationGuide:
            "2 times 1 equals 2. So the limit as x approaches 0 of e to the 2x minus 1 over x is 2.",
          blocks: [
            {
              type: "answer",
              col: "center",
              text: "lim = 2",
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    id: "calc1-critical-points",
    unitId: "applications",
    title: "Critical Points & First Derivative Test",
    problem: "Find local extrema of f(x) = x^3 - 3x^2 - 9x + 4",
    summary: "Solve f'(x) = 0 for critical numbers, build a sign chart, and classify local max/min.",
    keywords: [
      "critical",
      "critical point",
      "critical number",
      "local max",
      "local min",
      "extrema",
      "increasing",
      "decreasing",
      "first derivative test",
      "sign chart",
    ],
    blueprint: {
      title: "Critical Points & First Derivative Test",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the function and First Derivative Test",
          narrationGuide:
            "We want to find all local maxima and minima of f of x equals x cubed minus 3x squared minus 9x plus 4. Our game plan is to find where f prime equals 0, then check how the sign of f prime changes around each critical number.",
          blocks: [
            {
              type: "equation",
              col: "header",
              text: "f(x) = x^3 - 3x^2 - 9x + 4",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "Critical pts: f'(x) = 0",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Differentiate and set f'(x) = 0",
          narrationGuide:
            "Differentiate term by term: x cubed becomes 3x squared, minus 3x squared becomes minus 6x, minus 9x becomes minus 9, and plus 4 drops to 0. Set this equal to 0 to find the critical numbers.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "f'(x) = 3x^2 - 6x - 9 = 0",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Factor out 3 and solve for x",
          narrationGuide:
            "Factor out the GCF of 3 to get 3 times x squared minus 2x minus 3 equals 0. Now factor the quadratic: we need two numbers that multiply to negative 3 and add to negative 2 — that is negative 3 and positive 1. Setting each factor to 0 gives critical numbers x equals negative 1 and x equals 3.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "3(x - 3)(x + 1) = 0  →  x = -1, 3",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "× → -3, + → -2: (-3, +1)",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Test the sign of f'(x) on each interval",
          narrationGuide:
            "Pick one test point in each interval and plug into 3 times x minus 3 times x plus 1. Left of negative 1, try x equals negative 2: 3 times negative 5 times negative 1 is positive 15, so f is increasing. Between negative 1 and 3, try x equals 0: 3 times negative 3 times 1 is negative 9, so f is decreasing. Right of 3, try x equals 4: 3 times 1 times 5 is positive 15, so f is increasing again.",
          blocks: [
            {
              type: "numberLine",
              col: "center",
              min: -3,
              max: 5,
              points: [
                { value: -1, style: "closed", label: "-1", color: "red" },
                { value: 3, style: "closed", label: "3", color: "red" },
              ],
              intervals: [
                { from: -3, to: -1, color: "green" },
                { from: 3, to: 5, color: "green" },
              ],
              label: "f'(x):  +  |  -  |  +",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Classify local max and local min",
          narrationGuide:
            "Read the sign changes straight off our number line. At x equals negative 1, f prime switches from positive to negative — the graph goes up then down, so x equals negative 1 is a local maximum. At x equals 3, f prime switches from negative to positive — down then up, so x equals 3 is a local minimum.",
          blocks: [
            {
              type: "answer",
              col: "center",
              text: "Local Max: x = -1 | Local Min: x = 3",
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    id: "calc1-related-rates",
    unitId: "applications",
    title: "Related Rates (Expanding Circle)",
    problem: "A circle's radius grows at 2 cm/s. Find dA/dt when r = 5 cm",
    summary: "Write the geometry formula, differentiate implicitly with respect to time t, then substitute.",
    keywords: [
      "related rates",
      "rate of change",
      "dr/dt",
      "dA/dt",
      "dv/dt",
      "expanding",
      "growing",
      "circle",
      "balloon",
      "ladder",
    ],
    blueprint: {
      title: "Related Rates: Expanding Circle",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "List givens and write the area formula",
          narrationGuide:
            "A circular ripple's radius is growing at 2 centimeters per second, which means dr/dt equals 2. We want dA/dt, the rate of change of the area, at the exact instant when r equals 5 centimeters. The geometry equation connecting area A and radius r is A equals pi r squared.",
          blocks: [
            {
              type: "equation",
              col: "header",
              text: "Given: dr/dt = 2 cm/s, r = 5 cm | Find: dA/dt",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "A = π·r^2",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Differentiate both sides with respect to time t",
          narrationGuide:
            "Never plug in r equals 5 before differentiating — r is changing with time! Differentiate A equals pi r squared with respect to t using the Chain Rule: on the left we get dA/dt, and on the right we bring down 2 to get 2 pi r times dr/dt.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "dA/dt = 2π·r · (dr/dt)",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "Differentiate BEFORE plugging in!",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Substitute r = 5 and dr/dt = 2",
          narrationGuide:
            "Now that we have the related-rates equation, plug in the snapshot values: r equals 5 and dr/dt equals 2. That gives dA/dt equals 2 pi times 5 times 2.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "dA/dt = 2π(5)(2)",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Multiply and box the rate with units",
          narrationGuide:
            "Multiply the numbers: 2 times 5 is 10, times 2 is 20, keeping pi exact. Don't forget the units: area changes in square centimeters per second. So dA/dt equals 20 pi square centimeters per second.",
          blocks: [
            {
              type: "answer",
              col: "center",
              text: "dA/dt = 20π cm^2/s",
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    id: "calc1-optimization",
    unitId: "applications",
    title: "Optimization (Maximum Area)",
    problem: "Maximize rectangular area along a river using 200 m of fencing",
    summary: "Express area in one variable using the constraint, solve A'(x) = 0, and verify it's a maximum.",
    keywords: [
      "optimization",
      "maximize",
      "minimize",
      "maximum area",
      "fencing",
      "perimeter",
      "constraint",
      "objective",
      "dimensions",
    ],
    blueprint: {
      title: "Optimization: Maximum Rectangular Area",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write objective and constraint equations",
          narrationGuide:
            "We have 200 meters of fencing to enclose a rectangular garden along a straight river, so we only fence 3 sides: two widths x and one length y. Our goal is to maximize the area A equals x times y, subject to the fencing constraint 2x plus y equals 200.",
          blocks: [
            {
              type: "equation",
              col: "header",
              text: "Maximize A = x·y  subject to  2x + y = 200",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "3 fenced sides: 2x + y = 200",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Solve constraint for y and substitute into A",
          narrationGuide:
            "To differentiate with one variable, solve 2x plus y equals 200 for y to get y equals 200 minus 2x. Substitute that into A equals x times y, then distribute x to get A of x equals 200x minus 2x squared.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "A(x) = x(200 - 2x) = 200x - 2x^2",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "y = 200 - 2x",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Differentiate and set A'(x) = 0",
          narrationGuide:
            "Take the derivative of A of x: the derivative of 200x is 200, and the derivative of minus 2x squared is minus 4x. Set A prime equal to 0 to find the critical width x.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "A'(x) = 200 - 4x = 0",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Solve for x and verify maximum",
          narrationGuide:
            "Add 4x to both sides to get 4x equals 200, then divide by 4 to find x equals 50 meters. Quick Second Derivative check: A double prime is negative 4, which is less than 0 — concave down, so x equals 50 is guaranteed to be a maximum.",
          blocks: [
            {
              type: "divide",
              col: "center",
              lhsNum: "4x",
              lhsDen: "4",
              rhsNum: "200",
              rhsDen: "4",
              cancel: "4",
            },
            {
              type: "note",
              col: "note",
              text: "A''(x) = -4 < 0 → Max ✓",
              color: "cyan",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Find y and compute maximum area",
          narrationGuide:
            "Plug x equals 50 back into y equals 200 minus 2x: 200 minus 100 gives y equals 100 meters. Multiplying 50 by 100 gives our maximum area of 5000 square meters.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "x = 50 m,  y = 200 - 2(50) = 100 m",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 6,
          label: "Box the maximum area",
          narrationGuide:
            "Our maximum possible garden area is 5000 square meters, achieved with dimensions 50 meters by 100 meters.",
          blocks: [
            {
              type: "answer",
              col: "center",
              text: "Max Area = 5000 m^2 (50m × 100m)",
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
];
