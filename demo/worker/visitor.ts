const NAME = "gk_visitor";
const MAX_AGE_S = 2_592_000;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export function readVisitor(request: Request): string | null {
  for (const pair of (request.headers.get("Cookie") ?? "").split(";")) {
    const [name, value] = pair.trim().split("=", 2);
    if (name === NAME && value !== undefined && ID.test(value)) return value;
  }
  return null;
}

export function visitorOf(request: Request): { id: string; cookie: string | null } {
  const known = readVisitor(request);
  if (known !== null) return { id: known, cookie: null };
  const id = crypto.randomUUID();
  return { id, cookie: `${NAME}=${id}; Max-Age=${String(MAX_AGE_S)}; Path=/; HttpOnly; Secure; SameSite=Lax` };
}
