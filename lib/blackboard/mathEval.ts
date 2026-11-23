// Safe, zero-dependency recursive-descent math evaluator for plotting curves
// Supports +, -, *, /, ^, (), implicit multiplication (e.g. 2x, 3x^2, 2(x-1)),
// constants (pi, e), and functions (sin, cos, tan, sqrt, abs, ln, log).

type Token =
  | { type: "num"; value: number }
  | { type: "id"; value: string }
  | { type: "op"; value: string }
  | { type: "lparen" }
  | { type: "rparen" };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = expr
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/⁴/g, "^4")
    .replace(/·|×/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi");

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      while (i < s.length && /[0-9.]/.test(s[i])) {
        numStr += s[i++];
      }
      const val = parseFloat(numStr);
      if (Number.isFinite(val)) tokens.push({ type: "num", value: val });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = "";
      while (i < s.length && /[a-zA-Z]/.test(s[i])) {
        id += s[i++];
      }
      tokens.push({ type: "id", value: id.toLowerCase() });
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i++;
      continue;
    }
    if ("+-*/^".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    i++;
  }

  // Insert implicit multiplication (e.g. 2 x -> 2 * x, 2 (x+1) -> 2 * (x+1), ) ( -> ) * ()
  const expanded: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const curr = tokens[idx];
    if (idx > 0) {
      const prev = tokens[idx - 1];
      const prevEndsVal =
        prev.type === "num" ||
        prev.type === "rparen" ||
        (prev.type === "id" && (prev.value === "x" || prev.value === "pi" || prev.value === "e"));
      const currStartsVal =
        curr.type === "lparen" || curr.type === "id" || curr.type === "num";
      if (prevEndsVal && currStartsVal) {
        expanded.push({ type: "op", value: "*" });
      }
    }
    expanded.push(curr);
  }

  return expanded;
}

export function compileMathExpression(rawExpr: string): (x: number) => number {
  // Strip leading "y =" or "f(x) =" if the AI included it
  const cleaned = rawExpr.replace(/^\s*(y|f\s*\(\s*x\s*\))\s*=\s*/i, "").trim();
  const tokens = tokenize(cleaned);

  return (x: number): number => {
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseExpr = (): number => {
      let left = parseTerm();
      while (peek()?.type === "op" && (peek() as { value: string }).value === "+" || peek()?.type === "op" && (peek() as { value: string }).value === "-") {
        const op = (consume() as { value: string }).value;
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    };

    const parseTerm = (): number => {
      let left = parseUnary();
      while (peek()?.type === "op" && ((peek() as { value: string }).value === "*" || (peek() as { value: string }).value === "/")) {
        const op = (consume() as { value: string }).value;
        const right = parseUnary();
        left = op === "*" ? left * right : left / right;
      }
      return left;
    };

    const parseUnary = (): number => {
      if (peek()?.type === "op" && (peek() as { value: string }).value === "-") {
        consume();
        return -parseUnary();
      }
      if (peek()?.type === "op" && (peek() as { value: string }).value === "+") {
        consume();
        return parseUnary();
      }
      return parsePower();
    };

    const parsePower = (): number => {
      const base = parsePrimary();
      if (peek()?.type === "op" && (peek() as { value: string }).value === "^") {
        consume();
        const exp = parseUnary();
        return Math.pow(base, exp);
      }
      return base;
    };

    const parsePrimary = (): number => {
      const tok = peek();
      if (!tok) return NaN;

      if (tok.type === "num") {
        consume();
        return tok.value;
      }

      if (tok.type === "lparen") {
        consume();
        const val = parseExpr();
        if (peek()?.type === "rparen") consume();
        return val;
      }

      if (tok.type === "id") {
        consume();
        if (tok.value === "x") return x;
        if (tok.value === "pi") return Math.PI;
        if (tok.value === "e") return Math.E;

        // Function call
        let arg = NaN;
        if (peek()?.type === "lparen") {
          consume();
          arg = parseExpr();
          if (peek()?.type === "rparen") consume();
        } else {
          arg = parseUnary();
        }

        switch (tok.value) {
          case "sin":
            return Math.sin(arg);
          case "cos":
            return Math.cos(arg);
          case "tan":
            return Math.tan(arg);
          case "sqrt":
            return Math.sqrt(arg);
          case "abs":
            return Math.abs(arg);
          case "ln":
            return Math.log(arg);
          case "log":
            return Math.log10(arg);
          default:
            return NaN;
        }
      }

      return NaN;
    };

    const result = parseExpr();
    return Number.isFinite(result) ? result : NaN;
  };
}
