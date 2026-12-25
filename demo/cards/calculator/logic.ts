import type { Decision, JsonObject, JsonValue } from "@kevinxu-cmd/genui-kit";

export type CalculatorFields = { expression?: JsonValue; result?: JsonValue };

export const ARITHMETIC = "arithmetic";
const MATH = /^[\d\s.,()+\-−*×/÷%]+$/u;
const SIGNED = /\d[\s.)]*[+\-−*×/÷%]/u;
const NUMBERS_IN_A_ROW = /\d\)?\s+\(?\d/u;
const NUMBER = /^[+\-−]?\$?\.?\d[\d.,]*$/u;
const COULD_BE_A_DATE = /^(?:[0-2]?\d|3[01])\/(?:(?:[0-2]?\d|3[01])(?:\/\d{0,4})?)?$/u;

function evaluate(tokens: string[]): number {
  let index = 0;
  function factor(): number {
    const token = tokens[index++];
    if (token === "-" || token === "+") return (token === "-" ? -1 : 1) * factor();
    let value = Number(token);
    if (token === "(") {
      value = sum();
      if (tokens[index++] !== ")") return NaN;
    }
    if (tokens[index] === "%") {
      index++;
      value /= 100;
    }
    return value;
  }
  function product(): number {
    let value = factor();
    while (tokens[index] === "*" || tokens[index] === "/") {
      const multiply = tokens[index++] === "*";
      const right = factor();
      if (!multiply && right === 0) return NaN;
      value = multiply ? value * right : value / right;
    }
    return value;
  }
  function sum(): number {
    let value = product();
    while (tokens[index] === "+" || tokens[index] === "-") {
      value = tokens[index++] === "+" ? value + product() : value - product();
    }
    return value;
  }
  const value = sum();
  return index === tokens.length ? value : NaN;
}

export function calculate(expression: string): number | null {
  if (expression.length > 300) return null;
  const tokens = expression.replaceAll("÷", "/").replaceAll("×", "*").replaceAll("−", "-")
    .match(/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|\S/giu);
  if (!tokens) return null;
  const result = evaluate(tokens);
  return Number.isFinite(result) ? Number(result.toPrecision(14)) : null;
}

export function calculation(expression: string): CalculatorFields {
  return { expression, result: calculate(expression) };
}

function expressionIn(text: string): string {
  return text.trim().replace(/^(?:open the )?(?:calculate|calculator|compute|what(?:'s| is))\s*:?\s*/iu, "")
    .replace(/^multiply (.+) by (.+)$/iu, "$1 × $2").replace(/^divide (.+) by (.+)$/iu, "$1 ÷ $2")
    .replace(/\s*\bpercent\b/giu, "%")
    .replace(/[?=]$/u, "").replaceAll("$", "").replace(/%\s+of\s+/giu, "% × ")
    .replace(/(\d),(?=\d{3}(?!\d))/gu, "$1").replace(/([\d)%])\s*x\s*(?=[\d(.]|$)/giu, "$1 × ")
    .replace(/\btimes\b/giu, "×").replace(/\bdivided by\b/giu, "÷").trim();
}

export function readCalculation(text: string): CalculatorFields {
  return calculation(expressionIn(text));
}

const spotted = (source: Decision["source"], odds: number): Decision =>
  ({ action: "calculate", probabilities: { calculate: odds, none: 1 - odds }, source, model: ARITHMETIC });

export function spotCalculation(text: string): Decision | null {
  const said = text.trim();
  if (NUMBER.test(said) || COULD_BE_A_DATE.test(said)) return spotted("offline", 0.55);
  const expression = expressionIn(said);
  return MATH.test(expression) && SIGNED.test(expression) && !NUMBERS_IN_A_ROW.test(expression) ? spotted("pin", 0.95) : null;
}

export function describe(patch: JsonObject): string {
  return typeof patch.result === "number" ? `Result ${String(patch.result)}` : "";
}
