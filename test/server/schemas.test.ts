import { expect, test } from "vitest";
import { fieldsSchema, requestSchema } from "../../src/server";
import { config } from "../fixtures/config";

const event = {
  messageId: "6f1c2b8e-1d2a-4b7e-9a3c-1f2e3d4c5b6a",
  action: "send_email",
  probabilities: { send_email: 0.8, none: 0.2 },
  source: "model",
  model: "m-1",
  outcome: "sent",
};
const dana = { id: "c1", label: "Dana Lee", detail: "dana.lee@company.example", value: "dana.lee@company.example" };
const validEmail = { to: [dana], subject: "Q3", body: "Hi Dana" };

test("an observe event never carries text", () => {
  expect(requestSchema(config, 2000).safeParse({ op: "observe", event, timeZone: "America/New_York" }).success).toBe(true);
  expect(requestSchema(config, 2000).safeParse({ op: "observe", event: { ...event, text: "hi" }, timeZone: "America/New_York" }).success).toBe(false);
});

test("fields are checked by kind, and nothing extra gets in", () => {
  const send = fieldsSchema(config.actions.send_email);
  expect(send.safeParse(validEmail).success).toBe(true);
  expect(send.safeParse({ ...validEmail, subject: 3 }).success).toBe(false);
  expect(send.safeParse({ ...validEmail, cc: "x" }).success).toBe(false);
  expect(send.safeParse({ subject: "Q3", body: "Hi" }).success).toBe(false);
});

test("a message over maxText is refused", () => {
  expect(requestSchema(config, 300).safeParse({ op: "decide", text: "a".repeat(300), timeZone: "America/New_York" }).success).toBe(true);
  expect(requestSchema(config, 300).safeParse({ op: "decide", text: "a".repeat(301), timeZone: "America/New_York" }).success).toBe(false);
});

test("an action the config does not have, a short key or a made-up time zone is refused", () => {
  const schema = requestSchema(config, 2000);
  expect(schema.safeParse({ op: "fill", text: "hi", action: "send_email", timeZone: "Asia/Tokyo" }).success).toBe(true);
  expect(schema.safeParse({ op: "fill", text: "hi", action: "launch_rocket", timeZone: "Asia/Tokyo" }).success).toBe(false);
  expect(schema.safeParse({ op: "fill", text: "hi", action: "send_email", timeZone: "Mars/Olympus" }).success).toBe(false);
  expect(schema.safeParse({ op: "run", action: "send_email", fields: {}, key: "short", text: "hi", timeZone: "America/New_York" }).success).toBe(false);
});

test("a required text field that is only spaces is empty", () => {
  expect(fieldsSchema(config.actions.send_email).safeParse({ ...validEmail, subject: "  " }).success).toBe(false);
});

test("a field named like an object built-in is unknown, not taken for one of the action's fields", () => {
  const fields = { to: [{ id: "c-1", label: "Dana", detail: "d", value: "d" }], subject: "Q3", body: "Hi" };
  const parse = (name: string) => fieldsSchema(config.actions.send_email).safeParse(JSON.parse(`${JSON.stringify(fields).slice(0, -1)},"${name}":"x"}`));
  for (const name of ["constructor", "toString", "hasOwnProperty"]) expect(parse(name).success, name).toBe(false);
  const proto = parse("__proto__");
  expect(proto.success && Object.hasOwn(proto.data, "__proto__")).toBe(false);
});

test("every request names a real time zone", () => {
  const schema = requestSchema(config, 2000);
  const bodies = [
    { op: "decide", text: "hi" },
    { op: "fill", text: "hi", action: "send_email" },
    { op: "context", action: "send_email", query: null },
    { op: "run", action: "send_email", fields: {}, key: "k-12345678", text: "hi" },
    { op: "observe", event },
    { op: "allowances" },
    { op: "grant", allowance: { action: "send_email", to: [], item: null, money: null, times: 1, days: 1 } },
    { op: "revoke", id: "a-1" },
    { op: "undo", action: "send_email", key: "k-12345678" },
  ];
  for (const body of bodies) {
    expect(schema.safeParse({ ...body, timeZone: "Asia/Tokyo" }).success, body.op).toBe(true);
    expect(schema.safeParse(body).success, body.op).toBe(false);
    expect(schema.safeParse({ ...body, timeZone: "Mars/Olympus" }).success, body.op).toBe(false);
  }
});
