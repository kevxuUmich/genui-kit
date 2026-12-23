import type { FillLine } from "./protocol";

function* complete(buffer: { text: string }): Generator {
  for (let newline = buffer.text.indexOf("\n"); newline >= 0; newline = buffer.text.indexOf("\n")) {
    const line = buffer.text.slice(0, newline).trim();
    buffer.text = buffer.text.slice(newline + 1);
    if (line) yield JSON.parse(line);
  }
}

export async function* readNdjson<T = FillLine>(body: ReadableStream<Uint8Array>): AsyncGenerator<T> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const buffer = { text: "" };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer.text += done ? decoder.decode() : decoder.decode(value, { stream: true });
      yield* complete(buffer) as Generator<T>;
      if (done) break;
    }
    const rest = buffer.text.trim();
    if (rest) yield JSON.parse(rest) as T;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
