import { createHandler } from "@kevinxu-cmd/genui-kit/server";
import config from "./genui.config";

export const POST = createHandler(config, {
  origins: ["http://localhost:3000"],
  identify: () => ({ org: "local", user: "reader" }),
  run: { take_note: (fields) => Promise.resolve(fields.body ?? null) },
});
