import type { Classifier } from "genui-kit/server";
import { geminiClassifier } from "genui-kit/server/gemini";

export function verify() {
  const classifier: Classifier = geminiClassifier({ apiKey: "" });
  if (typeof classifier.classify !== "function") throw new Error("Expected a classifier");
}
