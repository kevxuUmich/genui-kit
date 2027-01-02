import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import { drawnSpec, type DesignAnswer, type DrawnTool, type JsonObject } from "../../src/core";
import { DrawnCard, TransportError, useDrawnCard, type DesignTransport, type DrawnCardProps, type DrawnOptions } from "../../src/react";
import { deferred, type Deferred } from "../schedule";

const tool: DrawnTool = {
  name: "book_room",
  app: "Acme Rooms",
  description: "Books a room.",
  factsSchema: { properties: { place: {}, cost: {}, agenda: { type: "array", items: { properties: { topic: {}, minutes: {} } } }, rules: {} } },
  schema: { type: "object", properties: { seats: { enum: [4, 8, 12] }, private: { type: "boolean" }, day: { type: "string", format: "date" }, hours: { type: "integer" }, note: { type: "string" } } },
};
const fields: JsonObject = { seats: 8, private: false, day: "2027-01-08", hours: 1, note: "Design review" };
const facts: JsonObject = { place: "Cedar", cost: "$45", agenda: [{ topic: "What shipped", minutes: 10 }], rules: "No food" };
const answer: DesignAnswer = { parts: { place: "title", note: "note" }, style: { background: "#0d1117", rows: [["note"], ["seats"]] }, complete: true };

beforeEach(() => { localStorage.clear(); });

function open(first: { fields?: JsonObject; facts?: JsonObject | null; tool?: DrawnTool } = {}) {
  const answers: Deferred<DesignAnswer>[] = [];
  const design = vi.fn<DesignTransport["design"]>(() => {
    const next = deferred<DesignAnswer>();
    answers.push(next);
    return next.promise;
  });
  const onError = vi.fn();
  const hook = renderHook((props: typeof first) => useDrawnCard(props.tool ?? tool, props.fields ?? fields, { transport: { design }, onError, facts: props.facts === undefined ? facts : props.facts }), { initialProps: first });
  const reply = (index: number, value: DesignAnswer = answer) => act(async () => { answers[index]?.resolve(value); await answers[index]?.promise; });
  const fail = (index: number, error: Error) => act(async () => { answers[index]?.reject(error); await answers[index]?.promise.catch(() => undefined); });
  return { ...hook, design, onError, reply, fail, status: () => hook.result.current.status };
}

function Shown({ values = fields, options = {}, ...props }: { values?: JsonObject; options?: DrawnOptions } & Partial<DrawnCardProps>) {
  const card = useDrawnCard(tool, values, { facts, ...options });
  return <DrawnCard card={card} title="Book a room" onChange={() => undefined} {...props} />;
}

function shown(props: Parameters<typeof Shown>[0] = {}) {
  const onChange = vi.fn();
  const view = render(<Shown onChange={onChange} {...props} />);
  return { ...view, onChange };
}

test("the request carries the tool's shape and never a value", async () => {
  const h = open();
  expect(h.status()).toBe("drawing");
  const sent = JSON.stringify(h.design.mock.calls[0]?.[0]);
  for (const name of [...Object.keys(fields), ...Object.keys(facts), "Acme Rooms", "topic"]) expect(sent).toContain(name);
  for (const value of ["Design review", "2027-01-08", "Cedar", "$45", "What shipped", "No food"]) expect(sent).not.toContain(value);
  await h.reply(0);
  expect(h.result.current).toMatchObject({ status: "ready", answer: { parts: answer.parts, style: answer.style }, values: { ...facts, ...fields } });
});

test("the next request for the tool opens as a card at once", async () => {
  await open().reply(0);
  const seen: string[] = [];
  const design = vi.fn<DesignTransport["design"]>();
  renderHook(() => {
    const { status } = useDrawnCard(tool, { ...fields, note: "Another" }, { transport: { design }, facts });
    useLayoutEffect(() => { seen.push(status); });
  });
  expect(new Set(seen)).toEqual(new Set(["ready"]));
  expect(design).not.toHaveBeenCalled();
});

const ride = (...options: [id: string, detail: string][]): DrawnTool => ({
  ...tool,
  schema: { type: "object", properties: { ride: { type: "string", oneOf: options.map(([id, description]) => ({ const: id, title: id, description })) } } },
});
const rides = ride(["Standard", "$18.40"], ["Large", "$31.75"]);

test.each([
  ["a new price", ride(["Standard", "$19.10"], ["Large", "$31.75"])],
  ["another option", ride(["Standard", "$18.40"], ["Large", "$31.75"], ["Black", "$52.00"])],
])("a saved card is reused with %s, and shows it", async (_, next) => {
  await open({ tool: rides }).reply(0);
  const h = open({ tool: next, fields: { ride: "Standard" } });
  expect(h.status()).toBe("ready");
  expect(h.design).not.toHaveBeenCalled();
  expect(h.result.current.spec).toEqual(drawnSpec(next));
});

test("options that now need another part get a new card", async () => {
  await open({ tool: rides }).reply(0);
  expect(open({ tool: ride(["Standard", ""], ["Large", ""]) }).status()).toBe("drawing");
});

test("a design that a failed model left incomplete is shown but not saved", async () => {
  const h = open();
  await h.reply(0, { ...answer, complete: false });
  expect(h.status()).toBe("ready");
  expect(open().status()).toBe("drawing");
});

test("a failed request still gives a working card, and tells the app", async () => {
  const h = open();
  const error = new TransportError(503, "server");
  await h.fail(0, error);
  expect(h.result.current).toMatchObject({ status: "ready", answer: null });
  expect(h.onError).toHaveBeenCalledExactlyOnceWith("design", error);
  expect(h.design).toHaveBeenCalledTimes(1);
});

test("it waits for the facts, then asks once however often the values change", async () => {
  const h = open({ facts: null });
  expect([h.status(), h.design.mock.calls.length]).toEqual(["drawing", 0]);
  h.rerender({ facts });
  h.rerender({ facts, fields: { ...fields, note: "Edited" } });
  await h.reply(0);
  h.rerender({ facts, fields: { ...fields, note: "Edited again" } });
  expect([h.status(), h.design.mock.calls.length]).toEqual(["ready", 1]);
});

test("another tool ends the request before it, and its late answer is dropped", async () => {
  const h = open();
  h.rerender({ tool: { ...tool, name: "book_desk" } });
  expect(h.design.mock.calls[0]?.[1].signal.aborted).toBe(true);
  await h.reply(0);
  expect(h.status()).toBe("drawing");
  await h.reply(1);
  expect(h.status()).toBe("ready");
  h.unmount();
  expect(h.design).toHaveBeenCalledTimes(2);
});

test("a saved entry that is not a design is asked for again", async () => {
  await open().reply(0);
  const [name = ""] = Object.keys(localStorage);
  const [[key]] = JSON.parse(localStorage.getItem(name) ?? "[]") as [[string, string]];
  for (const text of ["{", "4", '{"parts":{}}']) {
    localStorage.setItem(name, JSON.stringify([[key, text]]));
    expect(open().status()).toBe("drawing");
    cleanup();
  }
});

test("with no models, every value is on a card that works, and it renders on the server", () => {
  const { onChange, container } = shown();
  for (const text of ["Cedar", "$45", "What shipped", "10", "No food"]) expect(container.textContent).toContain(text);
  expect(screen.getByRole("radio", { name: "8" })).toHaveProperty("checked", true);
  fireEvent.click(screen.getByRole("radio", { name: "12" }));
  fireEvent.click(screen.getByRole("radio", { name: "Yes" }));
  fireEvent.change(screen.getByLabelText("Note"), { target: { value: "Bring the demo" } });
  fireEvent.change(screen.getByLabelText("Day"), { target: { value: "2027-01-09" } });
  fireEvent.change(screen.getByLabelText("Hours"), { target: { value: "2.5" } });
  fireEvent.change(screen.getByLabelText("Hours"), { target: { value: "" } });
  expect(onChange.mock.calls).toEqual([[{ seats: 12 }], [{ private: true }], [{ note: "Bring the demo" }], [{ day: "2027-01-09" }], [{ hours: 2.5 }], [{ hours: null }]]);
  expect(renderToString(<Shown />)).toContain("Design review");
});

test("a value the field cannot hold is still shown", () => {
  shown({ values: { ...fields, day: "next Friday", hours: "about two", seats: 20 } });
  expect(screen.getByLabelText("Day")).toMatchObject({ value: "next Friday", type: "text" });
  expect(screen.getByLabelText("Hours")).toMatchObject({ value: "about two", type: "text" });
  expect(screen.getByRole("radio", { name: "20" })).toHaveProperty("checked", true);
});

test("the app can set the look and swap in its own part", () => {
  const Money = ({ name, field, value }: { name: string; field: { label: string }; value: unknown }) => <b>{`${name} ${field.label} ${String(value)}`}</b>;
  const { container } = shown({ className: "mine", look: { accent: "#5b21b6", labels: "inside" }, parts: { total: Money } });
  const card = container.querySelector<HTMLElement>("section.genui-card.mine");
  expect(card?.style.getPropertyValue("--genui-accent")).toBe("#5b21b6");
  expect(card?.dataset["labels"]).toBe("inside");
  expect(screen.getByText("cost Cost $45").tagName).toBe("B");
});

test("a picture loads only from https or its own data, and anything else is shown as text", () => {
  const own = { ...tool, factsSchema: { type: "object", properties: { photo: { type: "string", contentMediaType: "image/png" } } } };
  const Card = ({ photo }: { photo: string }) => <DrawnCard card={useDrawnCard(own, fields, { facts: { photo } })} title="Book a room" onChange={() => undefined} />;
  const { rerender, container } = render(<Card photo="https://x.test/a.png" />);
  expect(container.querySelector("img")?.referrerPolicy).toBe("no-referrer");
  rerender(<Card photo="http://x.test/a.png" />);
  expect(container.querySelector("img")).toBeNull();
  expect(container.textContent).toContain("http://x.test/a.png");
});

test("tabs open with the arrow keys, Home and End", async () => {
  const style = { tabs: [{ name: "Agenda", fields: ["agenda"] }, { name: "Rules", fields: ["rules"] }] };
  const design = vi.fn<DesignTransport["design"]>().mockResolvedValue({ parts: {}, style, complete: true });
  shown({ options: { transport: { design } } });
  const agenda = await screen.findByRole("tab", { name: "Agenda" });
  const open = () => screen.getByRole("tab", { selected: true }).textContent;
  for (const [key, name] of [["ArrowRight", "Rules"], ["ArrowRight", "Agenda"], ["ArrowLeft", "Rules"], ["Home", "Agenda"], ["End", "Rules"], ["a", "Rules"]] as const) {
    fireEvent.keyDown(screen.getByRole("tab", { selected: true }), { key });
    expect([open(), document.activeElement?.textContent]).toEqual([name, name]);
  }
  fireEvent.click(agenda);
  expect(open()).toBe("Agenda");
  expect(screen.getByRole("tabpanel").textContent).toContain("What shipped");
});
