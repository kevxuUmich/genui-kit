import type { FillLine } from "@kevinxu-cmd/genui-kit";
import { expect, test } from "vitest";
import { localRoute } from "../local-route";
import recordings from "./recordings.json" with { type: "json" };

type Route = (request: Request) => Promise<Response>;
const ZONE = "America/Los_Angeles";
const LUNCH = "lunch with sam friday at noon";
const TITLE = recordings.answers[LUNCH].texts.title;

const post = (route: Route, body: unknown) =>
  route(new Request("https://local.invalid/api/genui", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));

async function decisionOf(route: Route, text: string): Promise<{ action: string; source: string }> {
  const body = (await (await post(route, { op: "decide", text, timeZone: ZONE })).json()) as { decision: { action: string; source: string } };
  return body.decision;
}

async function filled(route: Route, text: string, action: string): Promise<Record<string, unknown>> {
  const response = await post(route, { op: "fill", text, action, timeZone: ZONE });
  const lines = (await response.text()).trim().split("\n").map((raw) => JSON.parse(raw) as FillLine);
  return Object.assign({}, ...lines.map((item) => {
    if (item.step === "lookup" && item.value) return { [item.field]: item.value };
    return "fields" in item ? item.fields : {};
  })) as Record<string, unknown>;
}

test("a recording answers its own text only, and a replay on another day reads friday as the coming one", async () => {
  const tuesday = localRoute(() => new Date("2026-12-15T18:00:00Z"));
  expect(await decisionOf(tuesday, "Lunch with  Sam friday at noon")).toMatchObject({ action: "create_event", source: "model" });
  expect(await decisionOf(tuesday, `${LUNCH} please`)).toMatchObject({ source: "offline" });
  const onTuesday = await filled(tuesday, LUNCH, "create_event");
  expect(onTuesday).toMatchObject({ title: TITLE, start: { dateTime: "2026-12-18T12:00", timeZone: ZONE } });
  const onSaturday = await filled(localRoute(() => new Date("2026-12-19T18:00:00Z")), LUNCH, "create_event");
  expect(onSaturday).toMatchObject({ title: TITLE, start: { dateTime: "2026-12-25T12:00", timeZone: ZONE } });
  expect(await filled(tuesday, `${LUNCH} please`, "create_event")).toMatchObject({ title: "Lunch with Sam" });
});

test("a text a scene pauses on before its message is whole is decided from its recording, and its fill writes nothing", async () => {
  const route = localRoute(() => new Date("2026-12-15T18:00:00Z"));
  expect(await decisionOf(route, "email dana the q3")).toMatchObject({ action: "send_email", source: "model" });
  const response = await post(route, { op: "fill", text: "email dana the q3", action: "send_email", timeZone: ZONE });
  const steps = (await response.text()).trim().split("\n").map((raw) => (JSON.parse(raw) as { step: string }).step);
  expect(steps).not.toContain("entities");
  expect(steps).not.toContain("texts");
});

test("a blank post opens #demo and an explicit channel takes precedence", async () => {
  const route = localRoute();
  for (const [text, id] of [["post a message", "demo"], ["post a message in #demo", "demo"], ["post a message in #eng", "eng"]] as const) {
    expect(await filled(route, text, "post_message")).toMatchObject({ channel: { id } });
  }
});

test("the route answers a channel's context for the message card, by the route's clock", async () => {
  const route = localRoute(() => new Date("2026-12-15T18:00:00Z"));
  const body = (await (await post(route, { op: "context", action: "post_message", query: { channel: "team" }, timeZone: ZONE })).json()) as { context: { channel: string; members: number; recent: { at: string }[] } };
  expect(body.context.channel).toBe("team");
  expect(body.context.members).toBe(12);
  expect(body.context.recent.every((post) => post.at < "2026-12-15T18:00:00.000Z")).toBe(true);
});

test("the route answers the ENG board for the issue card", async () => {
  const route = localRoute(() => new Date("2026-12-16T18:00:00Z"));
  const body = (await (await post(route, { op: "context", action: "create_issue", query: { board: "ENG" }, timeZone: ZONE })).json()) as { context: { nextId: string; columns: { id: string }[] } };
  expect(body.context.nextId).toBe("ENG-142");
  expect(body.context.columns.map((column) => column.id)).toEqual(["todo", "prog", "rev", "done"]);
});

test("the route answers the days left, the holidays and the team's time off for the time-off card, by the route's clock", async () => {
  const route = localRoute(() => new Date("2026-12-16T18:00:00Z"));
  const body = (await (await post(route, { op: "context", action: "request_time_off", query: { year: 2026 }, timeZone: ZONE })).json()) as { context: { today: string; daysLeft: number; holidays: { date: string }[] } };
  expect(body.context.today).toBe("2026-12-16");
  expect(body.context.daysLeft).toBe(12);
  expect(body.context.holidays.map((holiday) => holiday.date)).toContain("2026-12-25");
});

test("the route answers the week's calendars for the event card, the person's first", async () => {
  const route = localRoute(() => new Date("2026-12-15T18:00:00Z"));
  const query = { week: "2026-12-14", timeZone: "America/New_York", guests: ["sam-rivera"] };
  const body = (await (await post(route, { op: "context", action: "create_event", query, timeZone: ZONE })).json()) as { context: { week: string; people: { id: string }[] } };
  expect(body.context.week).toBe("2026-12-14");
  expect(body.context.people.map((person) => person.id)).toEqual(["you", "sam-rivera"]);
});
