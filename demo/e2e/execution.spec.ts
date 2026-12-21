import { expect, test } from "./fixtures";

test("removing an attachment in the panel and confirming runs through the local handler", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/#chat");
  const chat = page.getByRole("region", { name: "A chat assistant" });
  const composer = chat.getByRole("textbox", { name: "Message the assistant" });
  await composer.fill("email dana the q3 deck");
  const card = chat.getByRole("region", { name: "Send an email" });
  await card.getByRole("button", { name: /^Review/u }).click();
  const panel = chat.getByRole("complementary", { name: "Preview" });
  const preview = panel.getByRole("button", { name: "Preview Q3 deck.pdf" });
  await preview.press("Enter");
  const viewer = page.getByRole("dialog", { name: "Q3 deck.pdf" });
  await expect(viewer.getByRole("img", { name: /Q3 revenue/u })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(preview).toBeFocused();
  await panel.getByRole("button", { name: "Remove Q3 deck.pdf" }).click();
  await expect(card.getByRole("button", { name: "Remove Q3 deck.pdf" })).toHaveCount(0);
  await card.getByRole("button", { name: /^Dana Lee/u }).click();
  await composer.press("Enter");
  await expect(chat.getByRole("list", { name: "Thread" })).toContainText("Send an email");
});

const dana = { id: "dana", label: "Dana", detail: "Dana", value: "dana@example.com" };
const fill = [
  { step: "lookup", field: "to", query: "Dana", value: dana, ms: 1 },
  { step: "texts", fields: { subject: "Q3", body: "Hello Dana" }, ms: 2 },
  { step: "end", complete: true, missing: [], picks: [] },
].map((line) => JSON.stringify(line)).join("\n") + "\n";

test("a lost response keeps the same submission on retry and never records a local success", async ({ page }) => {
  const requests: object[] = [];
  await page.route("**/api/genui", async (route) => {
    const request = route.request().postDataJSON() as { op: string };
    if (request.op === "fill") return route.fulfill({ body: fill, contentType: "application/x-ndjson" });
    if (request.op === "decide") {
      const decision = { action: "send_email", probabilities: { send_email: 1, none: 0 }, source: "model", model: "test" };
      return route.fulfill({ json: { decision } });
    }
    if (request.op !== "run") return route.fulfill({ json: { context: null, account: null } });
    requests.push(request);
    if (requests.length === 1) return route.fulfill({ status: 503, json: { error: "server" } });
    return route.fulfill({ json: { ok: true, result: null } });
  });
  await page.goto("/#chat");
  const chat = page.getByRole("region", { name: "A chat assistant" });
  const composer = chat.getByRole("textbox", { name: "Message the assistant" });
  await composer.fill("send an email to dana");
  const card = chat.getByRole("region", { name: "Send an email" });
  await card.getByRole("button", { name: /^Review/u }).click();
  const confirm = card.getByRole("button", { name: /^Send an email/u });
  await confirm.click();
  await expect(card.getByRole("alert")).toContainText("may have run");
  await expect(card.getByLabel("Subject", { exact: true })).not.toBeEditable();
  await expect(chat.getByRole("list", { name: "Thread" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Send to agent" })).toHaveCount(0);
  await card.getByRole("button", { name: /^Check status/u }).click();
  await expect(chat.getByRole("list", { name: "Thread" })).toContainText("Send an email");
  expect(requests).toHaveLength(2);
  expect(requests[1]).toEqual({ ...requests[0], checkOnly: true });
});

test("choosing an action and changing the recipient invalidates the old confirmation before the refill", async ({ page }) => {
  const runs: unknown[] = [];
  await page.route("**/api/genui", async (route) => {
    const request = route.request().postDataJSON() as { op: string; text?: string };
    if (request.op === "decide") {
      const probabilities = { send_email: 0.48, post_message: 0.46, none: 0.06 };
      return route.fulfill({ json: { decision: { action: "send_email", probabilities, source: "model", model: "test" } } });
    }
    if (request.op === "fill") {
      const body = request.text === "tell dana" ? fill : JSON.stringify({ step: "texts", fields: { body: "Hi Sam", subject: "Q4" }, ms: 1 }) + "\n";
      return route.fulfill({ body, contentType: "application/x-ndjson" });
    }
    if (request.op === "run") runs.push(request);
    return route.fulfill({ json: { context: null, account: null } });
  });
  await page.goto("/#chat");
  const chat = page.getByRole("region", { name: "A chat assistant" });
  const composer = chat.getByRole("textbox", { name: "Message the assistant" });
  await composer.fill("tell dana");
  await chat.getByRole("group", { name: "Which did you mean?" }).getByRole("button", { name: "Send an email" }).click();
  await composer.press("Enter");
  const card = chat.getByRole("region", { name: "Send an email" });
  const confirm = card.getByRole("button", { name: /^Send an email/u });
  await expect(confirm).toBeEnabled();
  await composer.fill("tell sam instead");
  await composer.press("Enter");
  await expect(confirm).toBeDisabled();
  await expect(card.getByLabel("Message body")).toHaveValue("Hi Sam");
  await expect(confirm).toBeDisabled();
  expect(runs).toEqual([]);
});

test("choosing a shared candidate answers only the recipient question that was clicked", async ({ page }) => {
  const lee = { ...dana, label: "Dana Lee" };
  const ortiz = { id: "ortiz", label: "Dana Ortiz", detail: "Ortiz", value: "ortiz@example.com" };
  const sam = { id: "sam", label: "Sam Lee", detail: "Sam", value: "sam@example.com" };
  const body = [
    { step: "lookup", field: "to", query: "Dana", candidates: [lee, ortiz], ms: 1 },
    { step: "lookup", field: "to", query: "Lee", candidates: [lee, sam], ms: 1 },
    { step: "texts", fields: { subject: "Q3", body: "Hello" }, ms: 2 },
    { step: "end", complete: false, missing: ["to"], picks: ["to"] },
  ].map((line) => JSON.stringify(line)).join("\n") + "\n";
  await page.route("**/api/genui", (route) => {
    const { op } = route.request().postDataJSON() as { op: string };
    if (op === "fill") return route.fulfill({ body, contentType: "application/x-ndjson" });
    if (op === "decide") return route.fulfill({ json: { decision: { action: "send_email", probabilities: { send_email: 1 }, source: "model", model: "test" } } });
    return route.fulfill({ json: { context: null, account: null } });
  });
  await page.goto("/#chat");
  const chat = page.getByRole("region", { name: "A chat assistant" });
  await chat.getByRole("textbox", { name: "Message the assistant" }).fill("send an email to Dana and Lee");
  const card = chat.getByRole("region", { name: "Send an email" });
  await card.getByRole("button", { name: /^Review/u }).click();
  const question = card.getByRole("group", { name: "To: which “Lee”?" });
  await question.getByRole("button", { name: /Dana Lee/u }).click();
  await expect(question).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Send an email" })).toBeDisabled();
  await card.getByRole("group", { name: "To: which “Dana”?" }).getByRole("button", { name: /Dana Ortiz/u }).click();
  await expect(card.getByRole("button", { name: "Send an email" })).toBeEnabled();
  for (const name of ["Dana Lee", "Dana Ortiz"]) await expect(card.getByRole("button", { name: "Remove " + name })).toBeVisible();
});
