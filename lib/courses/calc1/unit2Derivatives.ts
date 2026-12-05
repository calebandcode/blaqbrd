import { CourseLesson } from "../types";

export const CALC1_UNIT2_DERIVATIVES: CourseLesson[] = [
  {
    id: "calc1-power-rule",
    unitId: "derivatives",
    title: "Power Rule with Negative Exponents",
    problem: "Differentiate f(x) = 4x^3 - 5x^2 + 6/x - 7",
    summary: "Rewrite reciprocal terms with negative exponents, apply the Power Rule term-by-term, and clean up.",
    keywords: [
      "power rule",
      "derivative",
      "differentiate",
      "f'(x)",
      "polynomial",
      "negative exponent",
      "constant rule",
    ],
    blueprint: {
      title: "Power Rule Differentiation",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the function and Power Rule",
          narrationGuide:
            "We need the derivative of f of x equals 4x cubed minus 5x squared plus 6 over x minus 7. Our main tool is the Power Rule: bring the exponent down in front and subtract 1 from the exponent.",
          blocks: [
            {
              type: "equation",
              col: "header",
              text: "f(x) = 4x^3 - 5x^2 + 6/x - 7",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "d/dx[x^n] = n·x^{n-1}",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Rewrite 6/x using a negative exponent",
          narrationGuide:
            "Before differentiating, always rewrite fractions with x in the denominator as negative powers so the Power Rule applies cleanly. 6 over x becomes 6 times x to the negative 1.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "f(x) = 4x^3 - 5x^2 + 6x^{-1} - 7",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "1/x = x^{-1}",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Apply Power Rule to every term",
          narrationGuide:
            "Now differentiate term by term. For 4x cubed, bring down 3 to get 4 times 3 times x to the 3 minus 1. For minus 5x squared, bring down 2 to get minus 5 times 2 times x to the 2 minus 1. For 6x to the negative 1, bring down negative 1 and subtract 1 from negative 1. And the derivative of the constant negative 7 is 0.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "f'(x) = 4(3)x^{2} - 5(2)x^{1} + 6(-1)x^{-2} - 0",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Multiply the coefficients",
          narrationGuide:
            "Multiply each coefficient carefully: 4 times 3 is 12x squared; minus 5 times 2 is minus 10x; and 6 times negative 1 is minus 6x to the negative 2.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "f'(x) = 12x^2 - 10x - 6x^{-2}",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Rewrite with positive exponents",
          narrationGuide:
            "Finally, move x to the negative 2 back to the denominator as x squared so our final derivative uses only positive exponents: f prime of x equals 12x squared minus 10x minus 6 over x squared.",
          blocks: [
            {
              type: "answer",
              col: "center",
              text: "f'(x) = 12x^2 - 10x - 6/x^2",
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    id: "calc1-product-rule",
    unitId: "derivatives",
    title: "Product Rule with Exponentials",
    problem: "Differentiate y = x^2 · e^{3x}",
    summary: "Identify f and g, compute f' and g', apply f'g + fg', and factor out the GCF.",
    keywords: [
      "product rule",
      "exponential",
      "e^x",
      "e^{3x}",
      "derivative",
      "differentiate",
      "f'g + fg'",
    ],
    blueprint: {
      title: "Product Rule Differentiation",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the product and Product Rule",
          narrationGuide:
            "We are differentiating y equals x squared times e to the 3x. Because two x-expressions are multiplied together, we must use the Product Rule: derivative of the first times the second, plus the first times the derivative of the second.",
          blocks: [
            {
              type: "equation",
              col: "header",
              text: "y = x^2 · e^{3x}",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "(fg)' = f'g + fg'",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Identify f, g and their derivatives",
          narrationGuide:
            "Let's label the two factors clearly. First factor: f equals x squared, so f prime is 2x. Second factor: g equals e to the 3x; by the Chain Rule, the derivative of e to the 3x is e to the 3x times the derivative of 3x, which gives 3e to the 3x.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "f = x^2 → f' = 2x",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "g = e^{3x} → g' = 3e^{3x}",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Substitute into f'g + fg'",
          narrationGuide:
            "Plug each piece directly into the Product Rule formula: f prime is 2x times g which is e to the 3x, plus f which is x squared times g prime which is 3e to the 3x.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "y' = (2x)(e^{3x}) + (x^2)(3e^{3x})",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Clean up each term",
          narrationGuide:
            "Reorder the constants in front of each term to get 2x times e to the 3x plus 3x squared times e to the 3x.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "y' = 2x·e^{3x} + 3x^2·e^{3x}",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Factor out the GCF x·e^{3x}",
          narrationGuide:
            "Notice both terms share x and e to the 3x. Factoring out x times e to the 3x leaves 2 plus 3x inside parentheses. That factored form is super clean and ready for finding critical points later.",
          blocks: [
            {
              type: "answer",
              col: "center",
              text: "y' = x·e^{3x}(2 + 3x)",
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    id: "calc1-quotient-rule",
    unitId: "derivatives",
    title: "Quotient Rule",
    problem: "Differentiate f(x) = (2x + 1) / (x^2 + 3)",
    summary: "Apply (low·dHigh - high·dLow) / low^2 carefully and combine like terms in the numerator.",
    keywords: [
      "quotient rule",
      "fraction derivative",
      "rational derivative",
      "low d high",
      "derivative",
      "differentiate",
    ],
    blueprint: {
      title: "Quotient Rule Differentiation",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the quotient and rule",
          narrationGuide:
            "We need the derivative of f of x equals 2x plus 1 over x squared plus 3. Since we have one function divided by another, we use the Quotient Rule: bottom times derivative of top, minus top times derivative of bottom, all over bottom squared.",
          blocks: [
            {
              type: "fraction",
              col: "header",
              prefix: "f(x) =",
              numerator: "2x + 1",
              denominator: "x^2 + 3",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "(u/v)' = (v·u' - u·v') / v^2",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Find u' and v'",
          narrationGuide:
            "Let's compute the pieces first so we never mix up a sign. Top u is 2x plus 1, so u prime is 2. Bottom v is x squared plus 3, so v prime is 2x.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "u = 2x + 1 → u' = 2",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "v = x^2 + 3 → v' = 2x",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Substitute into the Quotient Rule",
          narrationGuide:
            "Now plug into v times u prime minus u times v prime over v squared: x squared plus 3 times 2, minus 2x plus 1 times 2x, all divided by x squared plus 3 quantity squared.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "f'(x) =",
              numerator: "(x^2 + 3)(2) - (2x + 1)(2x)",
              denominator: "(x^2 + 3)^2",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Expand the numerator carefully",
          narrationGuide:
            "Distribute in the numerator while keeping the denominator factored. First product: 2 times x squared is 2x squared, plus 2 times 3 is 6. Second product with the minus sign: minus 2x times 2x is minus 4x squared, and minus 1 times 2x is minus 2x.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "f'(x) =",
              numerator: "2x^2 + 6 - 4x^2 - 2x",
              denominator: "(x^2 + 3)^2",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Combine like terms and box answer",
          narrationGuide:
            "Combine the x squared terms: 2x squared minus 4x squared is negative 2x squared. Bring down minus 2x and plus 6. Never expand the denominator — leave it cleanly factored as x squared plus 3 squared.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "f'(x) =",
              numerator: "-2x^2 - 2x + 6",
              denominator: "(x^2 + 3)^2",
              boxed: true,
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    id: "calc1-chain-rule",
    unitId: "derivatives",
    title: "Chain Rule with Trig Functions",
    problem: "Differentiate y = sin(4x^2 - 3x)",
    summary: "Differentiate the outer trig function while keeping the inside fixed, then multiply by the inside derivative.",
    keywords: [
      "chain rule",
      "composite",
      "sin",
      "cos",
      "trig derivative",
      "outer",
      "inner",
      "derivative",
      "differentiate",
    ],
    blueprint: {
      title: "Chain Rule with Trigonometry",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the composite function & Chain Rule",
          narrationGuide:
            "We want the derivative of y equals sine of 4x squared minus 3x. Because the polynomial 4x squared minus 3x sits inside the sine function, we apply the Chain Rule: derivative of the outside evaluated at the inside, times the derivative of the inside.",
          blocks: [
            {
              type: "equation",
              col: "header",
              text: "y = sin(4x^2 - 3x)",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "d/dx[sin(u)] = cos(u) · u'",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Identify the inner function u",
          narrationGuide:
            "Let u be the inside expression, 4x squared minus 3x. Using the Power Rule, the derivative u prime is 4 times 2x minus 3, which equals 8x minus 3.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "u = 4x^2 - 3x",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "u' = 8x - 3",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Apply outer derivative and multiply by u'",
          narrationGuide:
            "The derivative of sine is cosine, keeping the exact inside 4x squared minus 3x untouched. Then multiply by the inside derivative, 8x minus 3, in parentheses.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "dy/dx = cos(4x^2 - 3x) · (8x - 3)",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Write polynomial factor in front",
          narrationGuide:
            "By standard convention, put the polynomial factor 8x minus 3 in front of cosine so nobody accidentally thinks it belongs inside the angle. Our final answer is 8x minus 3 times cosine of 4x squared minus 3x.",
          blocks: [
            {
              type: "answer",
              col: "center",
              text: "dy/dx = (8x - 3)cos(4x^2 - 3x)",
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
  {
    id: "calc1-implicit-diff",
    unitId: "derivatives",
    title: "Implicit Differentiation",
    problem: "Find dy/dx for x^2 + 2xy - y^2 = 7",
    summary: "Differentiate both sides with respect to x, attach dy/dx to every y-derivative, then factor and solve.",
    keywords: [
      "implicit",
      "implicit differentiation",
      "dy/dx",
      "y'",
      "xy",
      "curve",
      "derivative",
    ],
    blueprint: {
      title: "Implicit Differentiation",
      layout: "single",
      steps: [
        {
          stepNumber: 1,
          label: "Write the implicit equation",
          narrationGuide:
            "We want to find dy/dx for x squared plus 2xy minus y squared equals 7. Because y is tangled up inside the equation, we differentiate both sides with respect to x, remembering to multiply by dy/dx whenever we differentiate a y term.",
          blocks: [
            {
              type: "equation",
              col: "header",
              text: "x^2 + 2xy - y^2 = 7",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "d/dx[y^n] = n·y^{n-1}·(dy/dx)",
              color: "cyan",
              boxed: true,
            },
          ],
        },
        {
          stepNumber: 2,
          label: "Differentiate every term with respect to x",
          narrationGuide:
            "Go term by term carefully. The derivative of x squared is 2x. For 2xy, use the Product Rule: derivative of 2x is 2 times y, plus 2x times the derivative of y which is dy/dx. Next, the derivative of minus y squared is minus 2y times dy/dx. On the right, the derivative of the constant 7 is 0.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "2x + 2y + 2x(dy/dx) - 2y(dy/dx) = 0",
              color: "white",
            },
            {
              type: "note",
              col: "note",
              text: "Product Rule on 2xy",
              color: "yellow",
              boxed: false,
            },
          ],
        },
        {
          stepNumber: 3,
          label: "Move non-(dy/dx) terms to the right",
          narrationGuide:
            "Keep all terms containing dy/dx on the left, and subtract 2x and 2y from both sides to move them to the right.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "2x(dy/dx) - 2y(dy/dx) = -2x - 2y",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 4,
          label: "Factor out dy/dx on the left",
          narrationGuide:
            "Now factor dy/dx out of the left-hand side, leaving 2x minus 2y inside parentheses.",
          blocks: [
            {
              type: "equation",
              col: "center",
              text: "(dy/dx)(2x - 2y) = -2x - 2y",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 5,
          label: "Divide by (2x - 2y)",
          narrationGuide:
            "Divide both sides by 2x minus 2y to isolate dy/dx. Notice every single term in both numerator and denominator has a common factor of 2.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "dy/dx =",
              numerator: "-2x - 2y",
              denominator: "2x - 2y",
              color: "white",
            },
          ],
        },
        {
          stepNumber: 6,
          label: "Cancel the common factor 2",
          narrationGuide:
            "Divide top and bottom by 2 to simplify completely: negative x minus y over x minus y. You can also write this as x plus y over y minus x — both are equivalent.",
          blocks: [
            {
              type: "fraction",
              col: "center",
              prefix: "dy/dx =",
              numerator: "-x - y",
              denominator: "x - y",
              boxed: true,
              boxColor: "red",
            },
          ],
        },
      ],
    },
  },
];
