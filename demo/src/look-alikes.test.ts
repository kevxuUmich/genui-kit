import type { GenuiConfig } from "genui-kit";
import { expect, test } from "vitest";
import config from "./genui.config";
import { lookAlikes } from "./look-alikes";

const tools = Object.values(config.actions as GenuiConfig["actions"]).map((action) => action.tool);

test("every look-alike is registered under the exact name of a tool the agent calls", () => {
  expect(Object.keys(lookAlikes).length).toBeGreaterThan(0);
  for (const name of Object.keys(lookAlikes)) expect(tools).toContain(name);
});

test("the mail, message, event, time-off and issue look-alikes are registered", () => {
  expect(Object.keys(lookAlikes)).toEqual(expect.arrayContaining(["mail_send", "chat_post_message", "calendar_create_event", "hr_request_time_off", "tracker_create_issue"]));
});
