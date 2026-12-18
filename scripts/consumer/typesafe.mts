import type { Classifier } from "genui-kit/server";
import { typesafeClassifier } from "genui-kit/server/typesafe";

export function verify() {
  const classifier: Classifier = typesafeClassifier({ apiKey: "" });
  if (typeof classifier.classify !== "function") throw new Error("Expected a classifier");
}
