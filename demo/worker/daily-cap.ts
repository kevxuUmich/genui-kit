import { DurableObject } from "cloudflare:workers";

type Day = { day: string; decisions: number; fills: number; views: number; limits: number; caps: number };

const COLUMN = { decide: "decisions", fill: "fills", generate: "views" } as const;

export class DailyCap extends DurableObject {
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, decisions INTEGER NOT NULL DEFAULT 0, fills INTEGER NOT NULL DEFAULT 0, limits INTEGER NOT NULL DEFAULT 0, caps INTEGER NOT NULL DEFAULT 0)",
    );
    const columns = this.sql.exec<{ name: string }>("SELECT name FROM pragma_table_info('days')").toArray();
    if (!columns.some(({ name }) => name === "views")) this.sql.exec("ALTER TABLE days ADD COLUMN views INTEGER NOT NULL DEFAULT 0");
  }

  take(kind: keyof typeof COLUMN, cap: number): boolean {
    const day = this.today();
    const column = COLUMN[kind];
    const { used } = this.sql.exec<{ used: number }>(`SELECT ${column} AS used FROM days WHERE day = ?`, day).one();
    if (used >= cap) {
      this.sql.exec("UPDATE days SET caps = caps + 1 WHERE day = ?", day);
      return false;
    }
    this.sql.exec(`UPDATE days SET ${column} = ${column} + 1 WHERE day = ?`, day);
    return true;
  }

  limited(): void {
    this.sql.exec("UPDATE days SET limits = limits + 1 WHERE day = ?", this.today());
  }

  private today(): string {
    const day = new Date().toISOString().slice(0, 10);
    for (const before of this.sql.exec<Day>("SELECT day, decisions, fills, views, limits, caps FROM days WHERE day < ? ORDER BY day", day)) {
      console.log(JSON.stringify(before));
    }
    this.sql.exec("DELETE FROM days WHERE day < ?", day);
    this.sql.exec("INSERT OR IGNORE INTO days (day) VALUES (?)", day);
    return day;
  }
}
