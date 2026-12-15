import { expect, test } from "vitest";
import { readNdjson, type FillLine } from "../../src/core";

function streamOf(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

test("lines split across chunks, even inside a character, read whole", async () => {
  const bytes = new TextEncoder().encode('{"step":"texts","fields":{"subject":"Café"},"ms":3}\n{"step":"end","complete":true,"missing":[],"picks":[]}');
  const cut = bytes.indexOf(0xc3) + 1;
  const out: FillLine[] = [];
  for await (const line of readNdjson(streamOf([bytes.slice(0, 7), bytes.slice(7, cut), bytes.slice(cut)]))) out.push(line);
  expect(out).toEqual([
    { step: "texts", fields: { subject: "Café" }, ms: 3 },
    { step: "end", complete: true, missing: [], picks: [] },
  ]);
});
