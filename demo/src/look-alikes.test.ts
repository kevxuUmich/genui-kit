import type { GenuiConfig } from "@kevinxu-cmd/genui-kit";
import { expect, test } from "vitest";
import config from "./genui.config";
import { lookAlikes } from "./look-alikes";

const tools = Object.values(config.actions as GenuiConfig["actions"]).map((action) => action.tool);

test("each demo tool has a card registered under its exact name", () => {
  expect(Object.keys(lookAlikes).sort()).toEqual(tools.toSorted());
});
