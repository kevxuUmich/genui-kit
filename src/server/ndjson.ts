import type { FillLine, ViewLine } from "../core";

export function ndjsonResponse(lines: AsyncIterable<FillLine | ViewLine>, onCancel: () => void = () => undefined): Response {
  const encoder = new TextEncoder();
  const iterator = lines[Symbol.asyncIterator]();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await iterator.next();
      if (next.done) controller.close();
      else controller.enqueue(encoder.encode(`${JSON.stringify(next.value)}\n`));
    },
    async cancel() {
      onCancel();
      await iterator.return?.();
    },
  });
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}

export function channel<T>() {
  const queue: T[] = [];
  let wake: (() => void) | null = null;
  let open = true;
  const nudge = () => {
    wake?.();
    wake = null;
  };
  return {
    push(item: T) {
      queue.push(item);
      nudge();
    },
    close: () => {
      open = false;
      nudge();
    },
    async *drain(): AsyncGenerator<T> {
      for (;;) {
        for (let item = queue.shift(); item !== undefined; item = queue.shift()) yield item;
        if (!open) return;
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
    },
  };
}
