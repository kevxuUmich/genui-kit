import type { RouteError } from "../core";

export class ConfigError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(problems.join("\n"));
    this.name = "ConfigError";
    this.problems = problems;
  }
}

export class RunNotStartedError extends Error {
  override name = "RunNotStartedError";
}

export class WriterAuthError extends Error {
  constructor(message = "The writer's credential was refused.") {
    super(message);
    this.name = "WriterAuthError";
  }
}

export function json(status: number, body: unknown, headers?: HeadersInit): Response {
  const response = new Response(JSON.stringify(body), { status, headers: headers ?? {} });
  response.headers.set("Content-Type", "application/json");
  return response;
}

export function routeError(status: number, error: RouteError["error"], headers?: HeadersInit): Response {
  return json(status, { error } satisfies RouteError, headers);
}

export function logFailure(what: string, error: unknown): void {
  const reason = error instanceof Error ? `${error.name}: ${error.message}` : "a non-Error value";
  console.error(`genui-kit: ${what} failed with ${reason}`);
}

export type FailureLog = (what: string, error: unknown) => void;

export function failureLog(): FailureLog {
  const seen = new Set<string>();
  return (what, error) => {
    const kind = `${what}\u0000${error instanceof Error ? error.name : typeof error}`;
    if (seen.has(kind)) return;
    seen.add(kind);
    logFailure(what, error);
  };
}
