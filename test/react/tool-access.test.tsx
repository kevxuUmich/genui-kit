import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import type { DrawnTool, JsonObject } from "../../src/core";
import { DrawnCard, fetchTransport, TransportError, useDrawnCard, type DesignTransport, type DrawnOptions } from "../../src/react";

const tool: DrawnTool = {
  name: "grant", description: "Grants access",
  schema: { properties: {
    access: { type: "object", additionalProperties: { type: "string" } },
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
