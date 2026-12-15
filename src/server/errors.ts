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
