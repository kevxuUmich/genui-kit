import type { ViewLine } from "@kevinxu-cmd/genui-kit";
import { TransportError, type ViewTransport } from "@kevinxu-cmd/genui-kit/react";
import { expect, test, vi } from "vitest";
import { recordedViews } from "../recordings/views";
import { localTransport } from "../local-route";
import { VIEW_EXAMPLE } from "../screens/phrases";
import { viewTransport } from "./transport";

const o = { signal: new AbortController().signal, messageId: "m", timeZone: "UTC" };

async function read(t: ViewTransport, text: string): Promise<ViewLine[]> {
  const found: ViewLine[] = [];
  for await (const line of t.generate({ text }, o)) found.push(line);
  return found;
}

function answering(...answers: (ViewLine[] | TransportError)[]) {
  const generate = vi.fn<ViewTransport["generate"]>(async function* () {
    const answer = await Promise.resolve(answers.shift() ?? []);
    if (answer instanceof TransportError) throw answer;
    yield* answer;
  });
  return { generate };
}

test("the example and the way it was first typed both replay the recorded view", async () => {
  for (const text of [VIEW_EXAMPLE.text, "create an visualization for infectious diseases", " Create a Visualization for infectious diseases "]) {
    const lines = await read(localTransport, text);
    expect(lines[0], text).toEqual({ title: recordedViews[0]?.view.title });
    expect(lines.slice(-2)).toEqual([{ lead: recordedViews[0]?.view.lead }, { end: "done" }]);
    expect(new Set(lines.flatMap((line) => ("part" in line ? [line.part.kind] : []))).size).toBeGreaterThan(1);
  }
  await expect(read(localTransport, "compare the planets")).rejects.toMatchObject({ code: "unsupported" });
});

test("after the cap nothing more is asked live, and an unrecorded request still says it was the cap", async () => {
  const live = answering(new TransportError(429, "cap"));
  const t = viewTransport(live, localTransport);
  await expect(read(t, "compare the planets")).rejects.toMatchObject({ code: "cap" });
  await expect(read(t, "compare the moons")).rejects.toMatchObject({ code: "cap" });
  expect((await read(t, VIEW_EXAMPLE.text)).at(-1)).toEqual({ end: "done" });
  expect(live.generate).toHaveBeenCalledTimes(1);
});

test("a limit or a failure is shown as it is, and the next request is asked live again", async () => {
  const done: ViewLine[] = [{ end: "none" }];
  const live = answering(new TransportError(429, "limit"), new TransportError(500, "server"), done);
  const t = viewTransport(live, localTransport);
  await expect(read(t, VIEW_EXAMPLE.text)).rejects.toMatchObject({ code: "limit" });
  await expect(read(t, VIEW_EXAMPLE.text)).rejects.toMatchObject({ code: "server" });
  expect(await read(t, VIEW_EXAMPLE.text)).toEqual(done);
});
