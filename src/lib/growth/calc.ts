// Tiny arithmetic evaluator for the AI analyst's `calculate` tool:
// numbers, + - * / ^, parentheses and unary minus. No variables, no eval().
export function calculate(expression: string): number {
  const src = expression.replace(/,/g, "").replace(/₹/g, "");
  let i = 0;
  const peek = () => src[i];
  const skip = () => {
    while (src[i] === " ") i++;
  };
  const fail = (msg: string): never => {
    throw new Error(`${msg} at position ${i} in "${expression}"`);
  };

  function number(): number {
    skip();
    const m = /^\d+(\.\d+)?(e[+-]?\d+)?%?/i.exec(src.slice(i));
    if (!m) return fail("Expected a number");
    i += m[0].length;
    const v = Number(m[0].replace("%", ""));
    return m[0].endsWith("%") ? v / 100 : v;
  }
  function factor(): number {
    skip();
    if (peek() === "-") {
      i++;
      return -factor();
    }
    if (peek() === "+") {
      i++;
      return factor();
    }
    let v: number;
    if (peek() === "(") {
      i++;
      v = expr();
      skip();
      if (peek() !== ")") fail("Expected )");
      i++;
    } else v = number();
    skip();
    if (peek() === "^") {
      i++;
      v = v ** factor();
    }
    return v;
  }
  function term(): number {
    let v = factor();
    for (;;) {
      skip();
      const op = peek();
      if (op !== "*" && op !== "/") return v;
      i++;
      const r = factor();
      if (op === "/" && r === 0) fail("Division by zero");
      v = op === "*" ? v * r : v / r;
    }
  }
  function expr(): number {
    let v = term();
    for (;;) {
      skip();
      const op = peek();
      if (op !== "+" && op !== "-") return v;
      i++;
      const r = term();
      v = op === "+" ? v + r : v - r;
    }
  }
  if (src.length > 300) fail("Expression too long");
  const value = expr();
  skip();
  if (i < src.length) fail("Unexpected character");
  if (!Number.isFinite(value)) fail("Result is not a finite number");
  return value;
}
