import { createOfflineMatcher, normalise, type DecideRequest, type Decision, type GenuiConfig } from "../../core";
import type { ClassifyAnswer, ClassifyInput, Classifier, Ctx } from "../bindings";
import { failureLog, json, type FailureLog } from "../errors";
import { createMemo } from "../memo";

function fromAnswer(answer: ClassifyAnswer): Decision {
  const [action = "none"] = Object.entries(answer.probabilities).reduce<[string, number] | []>(
    (best, entry) => (best.length === 0 || entry[1] > best[1] ? entry : best),
    [],
  );
  const decision: Decision = { action, probabilities: answer.probabilities, source: "model", model: answer.model };
  if (answer.confidence !== undefined) decision.confidence = answer.confidence;
  return decision;
}

export function classifyInput(config: GenuiConfig, text: string): ClassifyInput {
  const options = Object.entries(config.actions).map(([name, spec]) => ({ name, definition: spec.criterion }));
  return { question: config.question, none: config.none, options, text };
}

async function ask(classifier: Classifier | undefined, input: ClassifyInput, ctx: Ctx, log: FailureLog): Promise<ClassifyAnswer | null> {
  if (!classifier) return null;
  try {
    return await classifier.classify(input, ctx);
  } catch (error) {
    if (error instanceof Response) throw error;
    if (!ctx.signal.aborted) log("the classifier", error);
    return null;
  }
}

export function createDecide(config: GenuiConfig, classifier: Classifier | undefined) {
  const offline = createOfflineMatcher(config);
  const memo = createMemo<Decision | null>(1000);
  const log = failureLog();
  return async (request: DecideRequest, ctx: Ctx): Promise<Response> => {
    if (ctx.signal.aborted) return json(200, { decision: offline(request.text) });
    const decision = await memo([ctx.org, normalise(request.text)], ctx.signal, async () => {
      const answer = await ask(classifier, classifyInput(config, request.text), ctx, log);
      return answer ? fromAnswer(answer) : null;
    });
    return json(200, { decision: decision ?? offline(request.text) });
  };
}
