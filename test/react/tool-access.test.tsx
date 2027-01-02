import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { DrawnTool, JsonObject } from "../../src/core";
import { DrawnCard, fetchTransport, TransportError, useDrawnCard, type DesignTransport, type DrawnOptions } from "../../src/react";

const tool: DrawnTool = {
  name: "grant", description: "Grants access",
  schema: { properties: {
    access: { type: "object", additionalProperties: { type: "string" } },
    member: { type: "object", properties: { add: {}, remove: {}, teams: { type: "array", items: { properties: { invite: {} } } } } },
    destination: { type: "string" }, cost: { type: "number" }, role: { enum: [1, "1", null] },
    day: { type: "string", format: "date" }, time: { type: "string", format: "time" },
  } },
  factsSchema: { properties: { files: { type: "array", items: { type: "object", properties: { path: {} } } } } },
};
const change = vi.fn();
const design = vi.fn<DesignTransport["design"]>();
function Card({ fields = {}, ...options }: DrawnOptions & { fields?: JsonObject }) {
  const card = useDrawnCard(tool, fields, options);
  return <><output>{card.status}</output><DrawnCard card={card} title="Grant" onChange={change} /></>;
}

beforeEach(() => {
  localStorage.clear();
  change.mockClear();
  design.mockReset().mockResolvedValue({ complete: true, parts: { files: "drawn" }, style: {} });
});

afterEach(() => { vi.useRealTimers(); });

test("structured edits include the specific operation and every nested label", () => {
  const target = "ada@example.test";
  const h = render(<Card fields={{ member: { add: target } }} />);
  const member = () => h.container.querySelector("[data-field=member]")?.textContent;
  expect(member()).toContain("Add");
  expect(member()).not.toContain("Remove");
  h.rerender(<Card fields={{ member: { remove: target, teams: [{ invite: "James" }] } }} />);
  expect(member()).not.toContain("Add");
  for (const value of ["Remove", target, "Teams", "Invite", "James"]) expect(member()).toContain(value);
});

test("refreshing facts keeps focus, hides old facts and makes no access or model requests", async () => {
  const checkTool = vi.fn(async () => undefined);
  const transport = { design, checkTool };
  const h = render(<Card transport={transport} facts={{ price: "$4" }} />);
  const input = await screen.findByLabelText("Destination");
  input.focus();
  for (let i = 0; i < 25; i++) {
    h.rerender(<Card transport={transport} facts={null} />);
    expect(h.container.textContent).toContain("refreshing");
    expect(h.container.textContent).not.toContain("$4");
    expect(document.activeElement).toBe(input);
    h.rerender(<Card transport={transport} facts={{ price: "$4" }} />);
    expect(document.activeElement).toBe(input);
    expect(h.container.textContent).toContain("ready");
  }
  expect(design).toHaveBeenCalledTimes(1);
  expect(checkTool).not.toHaveBeenCalled();
});

test("an open card verifies access without another design and disappears when permission expires", async () => {
  vi.useFakeTimers();
  const checkTool = vi.fn(async () => undefined).mockRejectedValueOnce(new TransportError(403, "forbidden"));
  const h = render(<Card transport={{ design, checkTool }} />);
  await act(async () => undefined);
  expect(h.container.textContent).toContain("ready");
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(h.container.textContent).toBe("unavailable");
  expect(h.container.querySelector("section")).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(checkTool).toHaveBeenCalledTimes(1);
  expect(design).toHaveBeenCalledTimes(1);
});

const offline = new TypeError("Failed to fetch");
const busy = new TransportError(503, "server");
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

test("an open card whose check fails keeps its text and turns approval off until a check passes", async () => {
  vi.useFakeTimers();
  const checkTool = vi.fn(async () => undefined).mockRejectedValueOnce(offline).mockRejectedValueOnce(busy);
  const onError = vi.fn();
  const h = render(<Card transport={{ design, checkTool }} onError={onError} fields={{ destination: "Cedar" }} />);
  await wait(0);
  const input = screen.getByLabelText("Destination");
  input.focus();
  for (const [ms, status, checks] of [[60_000, "refreshing", 1], [1_999, "refreshing", 1], [1, "refreshing", 2], [3_999, "refreshing", 2], [1, "ready", 3], [59_999, "ready", 3], [1, "ready", 4]] as const) {
    await wait(ms);
    expect([h.container.querySelector("output")?.textContent, checkTool.mock.calls.length]).toEqual([status, checks]);
    expect(document.activeElement).toBe(input);
    expect(input).toHaveProperty("value", "Cedar");
  }
  expect(onError).toHaveBeenCalledExactlyOnceWith("design", offline);
  expect(design).toHaveBeenCalledTimes(1);
});

test("checks slow down to one a minute while they fail, and start again at once when the network returns", async () => {
  vi.useFakeTimers();
  const checkTool = vi.fn(() => Promise.reject(offline));
  const h = render(<Card transport={{ design, checkTool }} />);
  await wait(60_000);
  const waits = [2, 4, 8, 16, 32, 60, 60];
  for (const [index, seconds] of waits.entries()) {
    await wait(seconds * 1000 - 1);
    expect(checkTool).toHaveBeenCalledTimes(index + 1);
    await wait(1);
    expect(checkTool).toHaveBeenCalledTimes(index + 2);
  }
  checkTool.mockResolvedValue(undefined as never);
  act(() => { window.dispatchEvent(new Event("online")); });
  await wait(0);
  expect(h.container.textContent).toContain("ready");
  h.unmount();
  await wait(120_000);
  expect(checkTool).toHaveBeenCalledTimes(waits.length + 2);
});

test.each([
  ["the network is down", offline], ["the route is busy", busy],
  ["the person asked too often", new TransportError(429, "rate_limited")], ["the server has no card models", new TransportError(501, "unsupported")],
])("when %s, the card opens with the usual parts once its access is checked", async (_, error) => {
  design.mockRejectedValue(error);
  const checkTool = vi.fn(async () => undefined);
  const h = render(<Card transport={{ design, checkTool }} />);
  await screen.findByText("ready");
  expect(h.container.querySelector("section")).not.toBeNull();
  h.unmount();
  checkTool.mockRejectedValue(new TransportError(403, "forbidden"));
  const refused = render(<Card transport={{ design, checkTool }} />);
  await screen.findByText("unavailable");
  expect(refused.container.querySelector("section")).toBeNull();
});

test("a saved design waits for its check without asking a model again", async () => {
  vi.useFakeTimers();
  const checkTool = vi.fn(async () => undefined);
  const first = render(<Card transport={{ design, checkTool }} />);
  await wait(0);
  first.unmount();
  checkTool.mockRejectedValueOnce(offline);
  const h = render(<Card transport={{ design, checkTool }} />);
  await wait(0);
  expect(h.container.textContent).toContain("refreshing");
  await wait(2_000);
  expect(h.container.textContent).toContain("ready");
  expect(design).toHaveBeenCalledTimes(1);
});

test("runtime keys stay visible locally and out of the design, the drawing and storage", async () => {
  localStorage.setItem("genui:drawings", JSON.stringify([["kit-1:old-private-data", "{}"]]));
  const name = "Person@example.test";
  const draw = vi.fn(async () => ({ html: "" }));
  const fields = { access: { [name]: "viewer" }, "private-key": "other" };
  const facts = { files: [{ path: "a", [name]: "editor" }], "private-fact": "more" };
  const { container } = render(<Card fields={fields} transport={{ design, draw }} facts={facts} />);
  await act(async () => undefined);
  expect(screen.getByText(name).parentElement?.textContent).toContain("viewer");
  expect(container.textContent).toContain("viewer");
  expect(draw).not.toHaveBeenCalled();
  const sent = JSON.stringify([design.mock.calls, localStorage]);
  for (const key of [name, "private-key", "private-fact", "old-private-data"]) expect(sent).not.toContain(key);
});

test("unavailable tools never use cached designs or trigger models", async () => {
  const h = render(<Card transport={{ design }} />);
  await screen.findByText("ready");
  h.unmount();
  const next = render(<Card transport={{ design }} available={false} />);
  expect(next.container.textContent).toContain("unavailable");
  expect(next.container.querySelector("section")).toBeNull();
  expect(design).toHaveBeenCalledTimes(1);
});

test("a refusal never becomes an editable fallback", async () => {
  design.mockRejectedValue(new TransportError(403, "forbidden"));
  const h = render(<Card transport={{ design }} />);
  await act(async () => undefined);
  expect(h.container.textContent).toContain("unavailable");
  expect(h.container.querySelector("section")).toBeNull();
});

test("a string URL stays editable, bad dates and times stay visible and a fact cannot fill an omitted argument", () => {
  const destination = "https://example.test/item.png";
  const h = render(<Card fields={{ destination, day: "2027-02-30", time: "24:70" }} facts={{ cost: 95 }} />);
  expect(h.container.querySelector("img")).toBeNull();
  expect(screen.getByLabelText("Destination")).toHaveProperty("value", destination);
  expect(screen.getByLabelText("Day")).toMatchObject({ type: "text", value: "2027-02-30" });
  expect(screen.getByLabelText("Time")).toMatchObject({ type: "text", value: "24:70" });
  expect(screen.getByLabelText("Cost")).toHaveProperty("value", "");
  expect(h.container.textContent).toContain("95");
});

test("mixed choices preserve types and an explicit null has its own selection", () => {
  render(<Card fields={{ role: null }} />);
  expect(screen.getByRole("radio", { name: "Null" })).toHaveProperty("checked", true);
  fireEvent.click(screen.getByRole("radio", { name: "1 (string)" }));
  expect(change).toHaveBeenCalledWith({ role: "1" });
});

test("the HTTP transport checks a cached design before showing it, even after sign-out", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json({ complete: true, parts: {}, style: {} }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ error: "forbidden" }, { status: 403 }));
  const transport = fetchTransport("/api", { fetch });
  for (const status of ["ready", "ready", "unavailable"]) {
    const h = render(<Card transport={transport} />);
    expect(h.container.textContent).toBe("drawing");
    await screen.findByText(status);
    h.unmount();
  }
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(fetch.mock.calls[1]?.[1]?.body).toContain('"checkOnly":true');
  expect(fetch.mock.calls[2]?.[1]?.body).toContain('"checkOnly":true');
});
