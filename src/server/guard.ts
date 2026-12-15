import type { Bindings } from "./bindings";
import { routeError } from "./errors";

export const MAX_BODY = 16 * 1024;

const isJson = (contentType: string | null) => contentType?.split(";")[0]?.trim().toLowerCase() === "application/json";

function originAllowed(origins: Bindings["origins"], origin: string | null): boolean {
  if (typeof origins === "function") return origins(origin);
  return origin !== null && origins.includes(origin);
}

async function readLimited(request: Request, limit: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function guard(request: Request, origins: Bindings["origins"]): Promise<string | Response> {
  if (request.method !== "POST") return routeError(405, "unsupported", { Allow: "POST" });
  if (!isJson(request.headers.get("Content-Type"))) return routeError(415, "unsupported");
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (declared > MAX_BODY) return routeError(413, "too_large");
  const body = await readLimited(request, MAX_BODY);
  if (body === null) return routeError(413, "too_large");
  if (!originAllowed(origins, request.headers.get("Origin"))) return routeError(403, "forbidden");
  return body;
}
