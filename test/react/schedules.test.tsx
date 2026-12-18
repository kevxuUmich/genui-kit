import { act } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { schedules } from "../schedule";
import { advance, dana, end, fail, fakeTransport, flush, key, lineStream, nextFrame, renderComposer, settle, sure, TEXT } from "./fakes";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

test.each(schedules("obsolete", "error", "current"))("only the current decision may be reused after $name", async ({ order }) => {
  const f = fakeTransport();
  const onError = vi.fn();
  const { result } = renderComposer(f.transport, { onError });
  const type = (text: string) => { act(() => { result.current.setText(text); }); };
  for (const text of [TEXT, "another prompt", TEXT]) {
    type(text);
    await advance(120);
  }
  expect(f.transport.decide.mock.calls.map(([, options]) => options.signal.aborted)).toEqual([true, true, false]);
  const steps = {
    obsolete: () => settle(f.decide(0), sure("post_message")),
    error: () => fail(f.decide(1), new Error("lost reply")),
    current: () => settle(f.decide(2), sure("send_email")),
  };
  let answered = false;
  for (const event of order) {
    await steps[event]();
    answered ||= event === "current";
    expect(result.current.card?.action).toBe(answered ? "send_email" : undefined);
  }
  type("");
  type(TEXT);
  await nextFrame();
  expect(result.current.card?.action).toBe("send_email");
  expect(f.transport.decide).toHaveBeenCalledTimes(3);
  expect(onError).not.toHaveBeenCalled();
});

test.each(schedules("late", "edit", "partial", "cut"))("an interrupted refill stays editable after $name", async ({ order }) => {
  const f = fakeTransport();
  const onError = vi.fn();
  const first = lineStream();
  const second = lineStream();
  const ignored = new AbortController().signal;
  f.transport.fill.mockImplementationOnce(() => first.iterate(ignored)).mockImplementationOnce(() => second.iterate(ignored));
  const { result } = renderComposer(f.transport, { onError });
  const type = (text: string) => { act(() => { result.current.setText(text); }); };
  const enter = () => { act(() => { result.current.onKeyDown(key("Enter")); }); };
  type("send an email to Dana");
  enter();
  await flush(() => { first.push({ step: "lookup", query: "Dana", field: "to", value: dana, ms: 1 }); });
  type("send an email to Sam");
  await advance(400);
  expect(f.transport.fill.mock.calls.map(([, options]) => options.signal.aborted)).toEqual([true, false]);
  const steps = {
    late: () => { first.push({ step: "lookup", query: "Dana", field: "to", value: dana, ms: 2 }, end); first.close(); },
    edit: () => { result.current.card?.props.set({ subject: "Mine" }); },
    partial: () => { second.push({ step: "texts", fields: { subject: "Generated", body: "Hello Sam" }, ms: 1 }); },
    cut: () => { second.fail(new Error("disconnected")); },
  };
  let edited = false;
  for (const event of order) {
    await flush(steps[event]);
    edited ||= event === "edit";
    const card = result.current.card;
    expect(card?.props.fields["to"]).toBeUndefined();
    if (edited) expect(card?.props.fields["subject"]).toBe("Mine");
    expect(card?.canConfirm).toBe(false);
    enter();
    expect(f.transport.run).not.toHaveBeenCalled();
  }
  expect(result.current.card?.filling).toBe(false);
  expect(result.current.card?.props.fields["body"]).toBe(order.indexOf("partial") < order.indexOf("cut") ? "Hello Sam" : undefined);
  expect(onError).toHaveBeenCalledExactlyOnceWith("fill", expect.any(Error));
});

test("choosing an action while the model is pending also prevents a late reply from restoring the forgotten decision", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  act(() => { result.current.force("send_email"); });
  await settle(f.decide(0), sure("post_message"));
  expect(result.current.card?.action).toBe("send_email");
  act(() => { result.current.setText(""); });
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  expect(f.transport.decide).toHaveBeenCalledTimes(2);
  expect(result.current.card).toBeNull();
});

test("a late shadow decision belongs to the message that was sent, even when a new message repeats it", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport, { shadow: true });
  const send = () => { act(() => { result.current.onKeyDown(key("Enter")); }); };
  const repeat = () => { act(() => { result.current.setText(TEXT); }); };
  repeat();
  send();
  repeat();
  await advance(120);
  await settle(f.decide(1), sure("send_email"));
  await settle(f.decide(0), sure("post_message"));
  send();
  repeat();
  await nextFrame();
  send();
  await flush();
  const events = f.transport.observe.mock.calls.map(([event]) => event);
  expect(events.map(({ action }) => action)).toEqual(["post_message", "send_email", "send_email"]);
  expect(new Set(events.map(({ messageId }) => messageId)).size).toBe(3);
  expect(f.transport.decide).toHaveBeenCalledTimes(2);
});
