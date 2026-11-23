import { BlackboardLesson } from "./types";

export const DEMO_LESSONS: BlackboardLesson[] = [
  {
    id: "zero-product-demo",
    title: "Zero Product Property",
    problem: "Solve (2x + 3)(4x - 5) = 0",
    topic: "Algebra",
    layout: "two-column",
    steps: [
      {
        id: "zp-1",
        title: "Write the factored equation",
        explanation:
          "Start at the top with (2x + 3)(4x - 5) = 0. By the Zero Product Property, set each factor equal to zero.",
        blocks: [
          { type: "equation", col: "header", text: "(2x + 3)(4x - 5) = 0" },
        ],
      },
      {
        id: "zp-2",
        title: "Solve the first factor: 2x + 3 = 0",
        explanation:
          "Set the first factor to zero on the left, subtract 3 from both sides, and cancel +3 with -3.",
        blocks: [
          {
            type: "stackedCancel",
            col: "left",
            leftTerm: "2x",
            topSign: "+",
            topNum: "3",
            rhs: "0",
            botSign: "-",
            botNum: "3",
            opColor: "red",
            slashColor: "red",
          },
        ],
      },
      {
        id: "zp-3",
        title: "Divide by 2 & box first solution",
        explanation:
          "Divide both sides by 2, cancel the 2s, and box our first root: x = -3/2.",
        blocks: [
          {
            type: "divide",
            col: "left",
            lhsNum: "2x",
            lhsDen: "2",
            rhsNum: "-3",
            rhsDen: "2",
            cancel: "2",
            slashColor: "red",
          },
          { type: "answer", col: "left", text: "x = -3/2", boxColor: "red" },
        ],
      },
      {
        id: "zp-4",
        title: "Solve the second factor: 4x - 5 = 0",
        explanation:
          "Now set the second factor to zero on the right, add 5 to both sides, and cancel -5 with +5.",
        blocks: [
          {
            type: "stackedCancel",
            col: "right",
            leftTerm: "4x",
            topSign: "-",
            topNum: "5",
            rhs: "0",
            botSign: "+",
            botNum: "5",
            opColor: "red",
            slashColor: "red",
          },
        ],
      },
      {
        id: "zp-5",
        title: "Divide by 4 & box second solution",
        explanation:
          "Divide both sides by 4, cancel the 4s, and box our second root: x = 5/4.",
        blocks: [
          {
            type: "divide",
            col: "right",
            lhsNum: "4x",
            lhsDen: "4",
            rhsNum: "5",
            rhsDen: "4",
            cancel: "4",
            slashColor: "red",
          },
          { type: "answer", col: "right", text: "x = 5/4", boxColor: "red" },
        ],
      },
    ],
  },
  {
    id: "quadratic-factoring-demo",
    title: "Factoring a Quadratic",
    problem: "Solve x^2 - 5x + 6 = 0",
    topic: "Quadratics",
    layout: "two-column",
    steps: [
      {
        id: "qf-1",
        title: "Write the quadratic equation",
        explanation:
          "Start at the top with x² - 5x + 6 = 0. We will solve it by factoring.",
        blocks: [
          { type: "equation", col: "header", text: "x^2 - 5x + 6 = 0" },
        ],
      },
      {
        id: "qf-2",
        title: "Find two numbers",
        explanation:
          "Find two numbers that multiply to +6 and add to -5: those are -2 and -3.",
        blocks: [
          { type: "note", col: "note", text: "(-2)(-3) = 6", color: "cyan" },
          { type: "note", col: "note", text: "-2 + (-3) = -5", color: "yellow" },
        ],
      },
      {
        id: "qf-3",
        title: "Write in factored form",
        explanation:
          "Rewrite the equation in factored form: (x - 2)(x - 3) = 0.",
        blocks: [
          { type: "equation", col: "header", text: "(x - 2)(x - 3) = 0" },
        ],
      },
      {
        id: "qf-4",
        title: "Solve x - 2 = 0",
        explanation:
          "Set the first factor to zero, add 2 to both sides, cancel, and box x = 2.",
        blocks: [
          {
            type: "stackedCancel",
            col: "left",
            leftTerm: "x",
            topSign: "-",
            topNum: "2",
            rhs: "0",
            botSign: "+",
            botNum: "2",
          },
          { type: "answer", col: "left", text: "x = 2" },
        ],
      },
      {
        id: "qf-5",
        title: "Solve x - 3 = 0",
        explanation:
          "Set the second factor to zero, add 3 to both sides, cancel, and box x = 3.",
        blocks: [
          {
            type: "stackedCancel",
            col: "right",
            leftTerm: "x",
            topSign: "-",
            topNum: "3",
            rhs: "0",
            botSign: "+",
            botNum: "3",
          },
          { type: "answer", col: "right", text: "x = 3" },
        ],
      },
    ],
  },
  {
    id: "linear-equation-demo",
    title: "Two-Step Linear Equation",
    problem: "Solve 3x - 7 = 14",
    topic: "Pre-Algebra",
    layout: "single",
    steps: [
      {
        id: "lin-1",
        title: "Add 7 to both sides",
        explanation:
          "Start with 3x - 7 = 14. Add 7 to both sides and cancel -7 with +7.",
        blocks: [
          {
            type: "stackedCancel",
            col: "center",
            leftTerm: "3x",
            topSign: "-",
            topNum: "7",
            rhs: "14",
            botSign: "+",
            botNum: "7",
          },
        ],
      },
      {
        id: "lin-2",
        title: "Divide both sides by 3",
        explanation:
          "14 + 7 = 21, so 3x = 21. Divide both sides by 3 and cancel the 3s.",
        blocks: [
          {
            type: "divide",
            col: "center",
            lhsNum: "3x",
            lhsDen: "3",
            rhsNum: "21",
            rhsDen: "3",
            cancel: "3",
          },
        ],
      },
      {
        id: "lin-3",
        title: "Simplify and box the answer",
        explanation: "21 divided by 3 is 7, so x = 7.",
        blocks: [{ type: "answer", col: "center", text: "x = 7" }],
      },
    ],
  },
  {
    id: "power-rule-demo",
    title: "Derivative: Power Rule",
    problem: "Find f'(x) for f(x) = 3x^4 - 2x^2 + 5x",
    topic: "Calculus",
    layout: "single",
    steps: [
      {
        id: "pr-1",
        title: "Write the function & rule",
        explanation:
          "Start with f(x) = 3x⁴ - 2x² + 5x, and recall the Power Rule: d/dx [xⁿ] = n·xⁿ⁻¹.",
        blocks: [
          { type: "equation", col: "left", text: "f(x) = 3x^4 - 2x^2 + 5x" },
          {
            type: "note",
            col: "note",
            text: "d/dx [x^n] = n·x^{n-1}",
            color: "cyan",
            boxed: true,
          },
        ],
      },
      {
        id: "pr-2",
        title: "Bring down each exponent",
        explanation:
          "Multiply each coefficient by its exponent and subtract 1 from every power.",
        blocks: [
          {
            type: "equation",
            col: "left",
            text: "f'(x) = 3(4)x^3 - 2(2)x^1 + 5(1)",
            color: "yellow",
            size: 46,
          },
        ],
      },
      {
        id: "pr-3",
        title: "Simplify & box the derivative",
        explanation:
          "Multiply the constants to get our final derivative: f'(x) = 12x³ - 4x + 5.",
        blocks: [
          { type: "arrow", col: "left" },
          { type: "answer", col: "left", text: "f'(x) = 12x^3 - 4x + 5" },
        ],
      },
    ],
  },
  {
    id: "pythagorean-triangle-demo",
    title: "Pythagorean Theorem & Graph",
    problem: "Find c for right triangle a = 3, b = 4",
    topic: "Geometry",
    layout: "two-column",
    steps: [
      {
        id: "pt-1",
        title: "Draw the right triangle",
        explanation:
          "Draw a right triangle with legs a = 3 and b = 4, and unknown hypotenuse c.",
        blocks: [
          { type: "equation", col: "header", text: "a^2 + b^2 = c^2" },
          {
            type: "triangle",
            col: "left",
            kind: "right",
            sideA: "a = 3",
            sideB: "b = 4",
            sideC: "c = ?",
            color: "cyan",
          },
        ],
      },
      {
        id: "pt-2",
        title: "Substitute a = 3 and b = 4",
        explanation:
          "Plug a = 3 and b = 4 into a squared plus b squared equals c squared.",
        blocks: [
          { type: "equation", col: "right", text: "3^2 + 4^2 = c^2" },
          { type: "equation", col: "right", text: "9 + 16 = c^2", color: "yellow" },
        ],
      },
      {
        id: "pt-3",
        title: "Take the square root",
        explanation:
          "9 plus 16 equals 25, and the square root of 25 gives us c = 5.",
        blocks: [
          { type: "equation", col: "right", text: "c = √25" },
          { type: "answer", col: "right", text: "c = 5", boxColor: "red" },
        ],
      },
    ],
  },
  {
    id: "parabola-graph-demo",
    title: "Graphing a Parabola",
    problem: "Graph y = x^2 - 4",
    topic: "Graphing",
    layout: "two-column",
    steps: [
      {
        id: "pg-1",
        title: "Write the equation & key points",
        explanation:
          "For y = x squared minus 4, the vertex is at (0, -4) and the x-intercepts are at (-2, 0) and (2, 0).",
        blocks: [
          { type: "equation", col: "header", text: "y = x^2 - 4" },
          { type: "note", col: "left", text: "Vertex: (0, -4)", color: "yellow" },
          { type: "note", col: "left", text: "Roots: (-2, 0), (2, 0)", color: "red" },
        ],
      },
      {
        id: "pg-2",
        title: "Plot the parabola",
        explanation:
          "Draw the coordinate plane, plot the curve y = x squared minus 4, and mark the vertex and both roots.",
        blocks: [
          {
            type: "graph",
            col: "right",
            xMin: -4,
            xMax: 4,
            yMin: -5,
            yMax: 5,
            curves: [{ expr: "x^2 - 4", color: "cyan", label: "y = x^2 - 4" }],
            points: [
              { x: 0, y: -4, label: "(0,-4)", color: "yellow" },
              { x: -2, y: 0, label: "(-2,0)", color: "red" },
              { x: 2, y: 0, label: "(2,0)", color: "red" },
            ],
          },
        ],
      },
    ],
  },
];
