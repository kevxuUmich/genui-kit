import { expect, test, vi } from "vitest";
import { drawnSpec, type DrawnTool } from "../../src/core";
import { createHandler, type Bindings } from "../../src/server";
import { config } from "../fixtures/config";
import { bindings, post } from "./request";

const entries = { type: "array", items: { type: "object", properties: { path: { type: "string" } } } };
const tool: DrawnTool = {
  name: "review_files", description: "Reviews files", app: "Example",
  schema: { properties: { changes: entries } },
  factsSchema: { properties: { files: entries, fees: entries } },
};
const spec = drawnSpec(tool, { fields: {} });
const design = { op: "design", tool: spec, timeZone: "UTC" };
const draw = {
  op: "draw", tool: { name: tool.name, app: tool.app }, timeZone: "UTC",
  piece: { name: "files", label: "Files", items: { path: { label: "Path" } } },
  look: { dark: false, ground: "#ffffff", text: "#000000", quiet: "#333333", line: "#888888", accent: "#111111" },
};

function app(options: Partial<Bindings>) {
  const pick = vi.fn(async () => ({}));
  const style = vi.fn(async () => ({}));
  const drawer = vi.fn(async () => "");
  const route = createHandler(config, bindings({ pick, style, draw: drawer, ...options }));
  return { status: async (request: object) => (await route(post(request))).status, calls: () => pick.mock.calls.length + style.mock.calls.length + drawer.mock.calls.length };
}

test("a connected tool without a configured action works until the host disconnects it", async () => {
  let connected = true;
  const host = app({ resolveTool: (name, ctx) => connected && ctx.org === "o1" && ctx.user === "u1" && name === tool.name ? spec : null });
  expect(await host.status(design)).toBe(200);
  expect(await host.status(draw)).toBe(200);
  connected = false;
  expect(await host.status(design)).toBe(403);
  expect(await host.status(draw)).toBe(403);
  expect(host.calls()).toBe(3);
});

test("a missing resolver, unknown tool or substituted definition cannot start a model", async () => {
  for (const options of [{}, { resolveTool: async () => null }, { resolveTool: () => ({ ...spec, name: "wrong" }) }]) {
    const host = app(options);
    expect(await host.status(design)).toBe(403);
    expect(await host.status(draw)).toBe(403);
    expect(host.calls()).toBe(0);
  }
  const host = app({ resolveTool: () => spec });
  expect(await host.status({ ...design, tool: { ...spec, does: "Other" } })).toBe(403);
  expect(await host.status({ ...design, tool: { ...spec, fields: {} } })).toBe(403);
  for (const piece of [{ label: "Wrong" }, { items: {} }, { name: "changes", label: "Changes" }, { name: "fees", label: "Fees" }]) {
    expect(await host.status({ ...draw, piece: { ...draw.piece, ...piece } })).toBe(403);
  }
  expect(host.calls()).toBe(0);
});

test("a saved design can be checked without a model and configured actions keep their access rules", async () => {
  const host = app({ resolveTool: () => spec });
  expect(await host.status({ ...design, checkOnly: true })).toBe(204);
  expect(host.calls()).toBe(0);
  const mail = { ...tool, name: "mail_send" };
  const blocked = app({ resolveTool: () => drawnSpec(mail), allowed: async () => false });
  expect(await blocked.status({ ...design, tool: drawnSpec(mail), checkOnly: true })).toBe(403);
  expect(await blocked.status({ ...draw, tool: { ...draw.tool, name: mail.name } })).toBe(403);
  expect(blocked.calls()).toBe(0);
});

test("checking open cards has its own limit and leaves the design allowance intact", async () => {
  const host = app({ resolveTool: () => spec });
  const check = { ...design, checkOnly: true };
  for (let n = 0; n < 60; n++) expect(await host.status(check)).toBe(204);
  expect(await host.status(check)).toBe(429);
  expect(host.calls()).toBe(0);
  expect(await host.status(design)).toBe(200);
});
