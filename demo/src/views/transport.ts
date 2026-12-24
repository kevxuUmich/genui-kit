import { TransportError, type ViewTransport } from "@kevinxu-cmd/genui-kit/react";

const codeOf = (error: unknown) => (error instanceof TransportError ? error.code : null);
const isClosed = (error: unknown): error is TransportError => codeOf(error) === "cap" || codeOf(error) === "unsupported";

export function viewTransport(live: ViewTransport, local: ViewTransport): ViewTransport {
  let closed: TransportError | null = null;
  return {
    async *generate(request, o) {
      if (!closed) {
        try {
          yield* live.generate(request, o);
          return;
        } catch (error) {
          if (!isClosed(error)) throw error;
          closed = error;
        }
      }
      try {
        yield* local.generate(request, o);
      } catch (error) {
        throw codeOf(error) === "unsupported" ? closed : error;
      }
    },
  };
}
