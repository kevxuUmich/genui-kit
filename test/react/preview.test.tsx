import { act, render, renderHook, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import type { JsonObject, Reason } from "../../src/core";
import { FieldPreview, usePreview } from "../../src/react";
import { config } from "../fixtures/config";
import { dana, described, fakeTransport, settle, withContext } from "./fakes";

const args = { to: [dana], subject: "Q3", body: "Here it is." };
const schema = {
  type: "object",
  properties: { subject: { type: "string", title: "Subject" }, body: { type: "string", description: "Body" }, tags: { type: "array" } },
};

test("an agent's call shows as its action's look-alike, and the person's edits come back as changes", async () => {
  const f = fakeTransport();
  const { result, rerender } = renderHook(
    ({ ran }) => usePreview("mail_send", { ...args }, { config: withContext(() => ({ thread: "t-1" })), transport: f.transport, ran }),
    { initialProps: { ran: false } },
  );
  expect(result.current).toMatchObject({ action: "send_email", props: { fields: args, mode: "approve" }, changes: [], account: null });
  expect(f.transport.context.mock.calls.map(([request]) => request)).toEqual([{ action: "send_email", query: { thread: "t-1" } }]);
  await settle(f.context(0), { context: { thread: ["earlier"] }, account: { id: "a-1", label: "you@company.example" } });
  expect(result.current).toMatchObject({ props: { context: { thread: ["earlier"] } }, account: { id: "a-1" } });
  act(() => {
    result.current.props.set({ subject: "Q3 numbers" });
  });
  expect(result.current.changes).toEqual([{ field: "subject", before: "Q3", after: "Q3 numbers" }]);
  rerender({ ran: true });
  act(() => {
    result.current.props.set({ subject: "Too late" });
  });
  expect(result.current).toMatchObject({ props: { mode: "record", fields: { subject: "Q3 numbers" } } });
  expect(result.current.changes).toEqual([{ field: "subject", before: "Q3", after: "Q3 numbers" }]);
  expect(f.transport.context).toHaveBeenCalledTimes(1);
  renderHook(() => usePreview("mail_send", args, { config: withContext(() => ({ thread: "t-2" })), transport: f.transport, ran: true }));
  expect(f.transport.context).toHaveBeenCalledTimes(1);
});

test("a tool outside the config borrows an action's fields through `action`", () => {
  const f = fakeTransport();
  const call: JsonObject = { subject: "Hi", to: [dana], cc: "sam@company.example" };
  const { result, rerender } = renderHook(({ sent }) => usePreview("gmail_send", sent, { config, transport: f.transport, action: "send_email" }), {
    initialProps: { sent: call },
  });
  expect(result.current.action).toBe("send_email");
  act(() => {
    result.current.props.set({ body: "Hello", cc: "nobody@company.example" });
  });
  expect(result.current.changes).toEqual([{ field: "body", before: null, after: "Hello" }]);
  rerender({ sent: { ...call, subject: "Hi again" } });
  expect(result.current.props.fields).toEqual({ ...call, subject: "Hi again" });
  expect(result.current.changes).toEqual([]);
});

test("a tool with no action is null, and FieldPreview draws each argument as text", () => {
  const f = fakeTransport();
  const { result } = renderHook(() => usePreview("crm_update", { note: "<b>x</b>" }, { config, transport: f.transport, action: "crm_note" }));
  expect(result.current).toMatchObject({ action: null, changes: [], account: null, props: { mode: "approve", fields: { note: "<b>x</b>" } } });
  expect(f.transport.context).not.toHaveBeenCalled();
  render(<FieldPreview toolName="crm_update" schema={schema} args={{ note: "<b>x</b>", tags: ["a", "b"], subject: "Hi" }} />);
  expect(screen.getByText("<b>x</b>")).toBeTruthy();
  expect(screen.getByText('["a","b"]')).toBeTruthy();
  expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual(["Subject", "tags", "note"]);
  expect(document.querySelector("b")).toBeNull();
});

test("FieldPreview shows before and after for an edit, and carries no styles of its own", () => {
  const props = {
    toolName: "mail_send",
    schema,
    args: { subject: "Q3 numbers", body: "Hi" },
    before: { subject: "Q3", body: "Hi" },
    account: { id: "a-1", label: "you@company.example" },
  };
  const { container, rerender } = render(<FieldPreview {...props} icon={<svg data-testid="icon" />} />);
  expect(screen.getByRole("region", { name: "mail_send" })).toBeTruthy();
  expect([screen.getByText("Q3").tagName, screen.getByText("Q3 numbers").tagName, screen.getByText("Hi").tagName]).toEqual(["DEL", "INS", "DD"]);
  expect(screen.getByText("you@company.example")).toBeTruthy();
  expect(screen.getByTestId("icon").parentElement?.getAttribute("aria-hidden")).toBe("true");
  expect(container.querySelectorAll("[style], [class]")).toHaveLength(0);
  const classNames = { name: "n", account: "a", rows: "rs", row: "r", label: "l", value: "v", before: "b" };
  rerender(<FieldPreview {...props} className="preview" classNames={classNames} />);
  expect(Array.from(container.querySelectorAll("[class]"), (node) => node.getAttribute("class"))).toEqual(["preview", "n", "a", "rs", "r", "l", "v", "b", "r", "l", "v"]);
});

test("new arguments under the same context query keep the answer in flight, and it lands without wiping an edit", async () => {
  const f = fakeTransport();
  const cfg = withContext(() => ({ thread: "t-1" }));
  const { result, rerender } = renderHook(({ sent }) => usePreview("mail_send", sent, { config: cfg, transport: f.transport }), {
    initialProps: { sent: args },
  });
  rerender({ sent: { ...args, body: "Here it is, again." } });
  act(() => {
    result.current.props.set({ subject: "Q3 numbers" });
  });
  await settle(f.context(0), { context: { thread: ["earlier"] }, account: { id: "a-1", label: "you@company.example" } });
  expect(result.current).toMatchObject({ props: { context: { thread: ["earlier"] }, fields: { subject: "Q3 numbers" } }, account: { id: "a-1" } });
  rerender({ sent: { ...args, body: "Third time." } });
  expect(result.current).toMatchObject({ props: { context: { thread: ["earlier"] }, fields: { subject: "Q3", body: "Third time." } } });
  expect(f.transport.context).toHaveBeenCalledTimes(1);
});

const spent: Reason = { kind: "money", money: { amount: 16.99, currency: "USD" } };
const reaches = (...people: typeof dana[]) => people.map(({ id, label }) => ({ id, label }));

test("the gate's reasons show until the person edits the call, and then the edit is judged on its own", () => {
  const f = fakeTransport();
  const zed = { ...dana, id: "c-zed", label: "Zed Park" };
  const { result, rerender } = renderHook(({ ran }) => usePreview("mail_send", args, { config: described, transport: f.transport, reasons: [spent], ran }), { initialProps: { ran: false } });
  expect(result.current).toMatchObject({ reasons: [spent], offer: { action: "send_email", to: reaches(dana), item: null, money: { each: 20 } } });
  act(() => { result.current.props.set({ to: [zed] }); });
  expect(result.current).toMatchObject({ reasons: [{ kind: "social", reaches: reaches(zed) }, { kind: "irreversible" }], offer: { to: reaches(zed) } });
  act(() => { result.current.props.set({ subject: "" }); });
  expect(result.current.reasons).toEqual([{ kind: "incomplete", fields: ["subject"] }]);
  rerender({ ran: true });
  expect(result.current).toMatchObject({ reasons: [], offer: null });
});

test("without the gate's reasons a call is judged locally, and one nobody described has no offer", () => {
  const f = fakeTransport();
  const preview = (tool: string, call: JsonObject) => renderHook(() => usePreview(tool, call, { config: described, transport: f.transport })).result.current;
  expect(preview("mail_send", args).reasons).toEqual([{ kind: "social", reaches: reaches(dana) }, { kind: "irreversible" }]);
  expect(preview("calendar_create_event", { title: "Focus", start: "2026-12-25T14:00", end: "2026-12-25T15:00" })).toMatchObject({ reasons: [], offer: null });
  expect(preview("chat_post_message", { channel: dana, message: "Hi" })).toMatchObject({ reasons: [{ kind: "undescribed" }], offer: null });
  expect(preview("crm_update", { note: "x" })).toMatchObject({ action: null, reasons: [{ kind: "undescribed" }], offer: null });
});

test("the offered limit is sized by the price and people the gate found, not by the ones the agent wrote", () => {
  const f = fakeTransport();
  const claimed = { money: { amount: 400, currency: "USD" }, reaches: [{ id: "c-stranger", label: "Dana Ruiz" }] };
  const inflated = { ...config, actions: { ...config.actions, send_email: { ...config.actions.send_email, effects: () => claimed } } };
  const found: Reason[] = [{ kind: "money", money: { amount: 17, currency: "USD" } }, { kind: "social", reaches: reaches(dana) }, { kind: "irreversible" }];
  const { result } = renderHook(() => usePreview("mail_send", args, { config: inflated, transport: f.transport, reasons: found }));
  expect(result.current.offer).toMatchObject({ to: reaches(dana), money: { currency: "USD", each: 20, total: 60 } });
});
