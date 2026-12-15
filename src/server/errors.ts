import type { RouteError } from "../core";

export class ConfigError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(problems.join("\n"));
    this.name = "ConfigError";
    this.problems = problems;
  }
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
