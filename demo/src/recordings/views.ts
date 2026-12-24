import { normalise, type View } from "@kevinxu-cmd/genui-kit";
import type { Generator } from "@kevinxu-cmd/genui-kit/server";
import recorded from "./views.json" with { type: "json" };

export type RecordedView = { asked: string[]; model: string; recordedAt: string; view: View };

export const recordedViews = recorded as RecordedView[];

export function recordedGenerator(from: RecordedView[]): Generator {
  return async function* ({ text }) {
    const said = normalise(text);
    const found = from.find(({ asked }) => asked.some((phrase) => normalise(phrase) === said));
    if (!found) throw Response.json({ error: "unsupported" }, { status: 501 });
    yield await Promise.resolve({ title: found.view.title });
    for (const part of found.view.parts) yield { part };
    yield { lead: found.view.lead };
  };
}
