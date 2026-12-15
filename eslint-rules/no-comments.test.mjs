import { RuleTester } from "eslint";
import { describe, it } from "vitest";
import rule from "./no-comments.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

new RuleTester().run("no-comments", rule, {
  valid: [
    "#!/usr/bin/env node\nrun();",
    "/* Copyright (c) 2026 Example. MIT License. */\nexport const a = 1;",
    "#!/usr/bin/env node\n/* SPDX-License-Identifier: MIT */\nrun();",
    "// eslint-disable-next-line no-console -- the CLI prints its report\nconsole.log(1);",
    "/* eslint-disable no-console */\nconsole.log(1);",
    "// https://github.com/facebook/react/issues/1\nexport const a = 1;",
  ],
  invalid: [
    { code: "// a helper\nexport const a = 1;", errors: 1 },
    { code: "export const a = 1; /** the answer */", errors: 1 },
    { code: "export const a = 1;\n/* Copyright later in the file */", errors: 1 },
    { code: "// see https://example.com for why\nexport const a = 1;", errors: 1 },
    { code: "// http://example.com\nexport const a = 1;", errors: 1 },
    { code: "// TODO: tidy\n// used to be async\nexport const a = 1;", errors: 2 },
  ],
});
