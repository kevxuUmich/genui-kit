import type { Writer } from "genui-kit/server";
import { claudeWriter } from "genui-kit/server/claude";

export function verify() {
  const writer: Writer = claudeWriter({ apiKey: "" });
  if (typeof writer.texts !== "function" || typeof writer.entities !== "function") throw new Error("Expected both writer methods");
}
