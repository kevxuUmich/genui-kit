import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import recordings from "../src/recordings/recordings.json" with { type: "json" };
import { expect, test } from "./fixtures";

const PRODUCT_NAMES =
  /\b(gmail|outlook|superhuman|slack|discord|microsoft teams|google calendar|gcal|calendly|cal\.com|fantastical|jira|asana|trello|linear\.app|notion\.so|airbnb|booking\.com|expedia|vrbo|chatgpt|openai|gemini|copilot|perplexity)\b/iu;
const BUILT = fileURLToPath(new URL("../dist/client/", import.meta.url));

const withoutCredit = (text: string) => text.replaceAll(recordings.models.decide, "");

const builtFiles = () =>
  readdirSync(BUILT, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));

test("generic tools keep product names out of the built assets and page text", async ({ page }) => {
  expect(builtFiles().length).toBeGreaterThan(0);
  for (const file of builtFiles()) expect(withoutCredit(readFileSync(file, "utf8")), file).not.toMatch(PRODUCT_NAMES);
  await page.goto("/");
  expect(await page.locator("body").innerText()).not.toMatch(PRODUCT_NAMES);
});
