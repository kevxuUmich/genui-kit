import { writeFileSync } from "node:fs";
import { checkView } from "@kevinxu-cmd/genui-kit";
import { claudeGenerator } from "@kevinxu-cmd/genui-kit/server/claude";
import { dayOf } from "../src/pace/take";
import type { RecordedView } from "../src/recordings/views";
import { VIEW_EXAMPLE } from "../src/screens/phrases";

const MODEL = "claude-haiku-5-5";
const ASKED = [VIEW_EXAMPLE.text, "create an visualization for infectious diseases"];

async function main(): Promise<void> {
  const now = new Date();
  const ctx = { request: new Request("https://record.invalid/"), signal: new AbortController().signal, org: "demo", user: "recorder", timeZone: "UTC", now, key: "", setHeader: () => undefined };
  const draft: { title: string; lead: string; parts: unknown[] } = { title: "", lead: "", parts: [] };
  for await (const chunk of claudeGenerator({ model: MODEL })({ text: VIEW_EXAMPLE.text, previous: null }, ctx)) {
    if ("title" in chunk) draft.title = chunk.title;
    else if ("lead" in chunk) draft.lead = chunk.lead;
    else draft.parts.push(chunk.part);
  }
  const view = checkView(draft);
  if (!view?.lead || view.parts.length < 2 || !["bars", "line"].includes(view.parts[0]?.kind ?? "")) throw new Error("The model's view was not worth keeping; nothing was written.");
  const recorded: RecordedView[] = [{ asked: ASKED, model: MODEL, recordedAt: dayOf(now), view }];
  writeFileSync(new URL("../src/recordings/views.json", import.meta.url), `${JSON.stringify(recorded, null, 2)}\n`);
  console.log(`Recorded "${view.title}" with ${String(view.parts.length)} parts.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
