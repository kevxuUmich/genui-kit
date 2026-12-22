import { expect, test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    class Speech {
      processLocally = false;
      static available() {
        return Promise.resolve(sessionStorage.getItem("model") ?? "unavailable");
      }
      static install() {
        sessionStorage.setItem("model", "available");
        return Promise.resolve(true);
      }
      onresult: (event: unknown) => void = () => undefined;
      onerror: (event: unknown) => void = () => undefined;
      onend = () => undefined;
      start() {
        if ("brave" in navigator && (!this.processLocally || sessionStorage.getItem("model") !== "available")) {
          this.onerror({ error: "network" });
          this.abort();
          return;
        }
        window.addEventListener("speech", this.receive);
      }
      receive = (event: Event) => {
        if (!(event instanceof CustomEvent)) return;
        if (event.detail === "denied") {
          this.onerror({ error: "not-allowed" });
          this.abort();
        } else this.onresult({ results: [{ 0: { transcript: "coffee" }, isFinal: false }] });
      };
      stop() {
        if (sessionStorage.getItem("delay-final")) window.addEventListener("finish", () => { this.finish(); }, { once: true });
        else this.finish();
      }
      finish() {
        this.onresult({ results: [{ 0: { transcript: "coffee tomorrow" }, isFinal: true }] });
        this.abort();
      }
      abort() {
        window.removeEventListener("speech", this.receive);
        this.onend();
      }
    }
    Object.defineProperty(window, "SpeechRecognition", { value: Speech });
  });
});

for (const id of ["home", "chat"]) {
  test(id + " previews speech and leaves the final transcript editable", async ({ page }) => {
    await page.goto("/#" + id);
    const box = page.locator("#" + id + " .composer");
    const input = box.locator("textarea");
    await input.fill("plan");
    await box.getByRole("button", { name: "Dictate message" }).click();
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("speech")));
    await expect(input).toHaveValue("plan coffee");
    await expect(box.getByRole("button", { name: "Send", exact: true })).toBeDisabled();
    await box.getByRole("button", { name: "Stop dictation" }).click();
    await expect(input).toHaveValue("plan coffee tomorrow");
    await expect(input).toBeEditable();
  });
}

test("returning to the draft after Stop keeps the preview until the final transcript arrives", async ({ page }) => {
  await page.addInitScript(() => { sessionStorage.setItem("delay-final", "yes"); });
  await page.goto("/#chat");
  const box = page.locator("#chat .composer");
  const input = box.locator("textarea");
  await input.fill("plan");
  await box.getByRole("button", { name: "Dictate message" }).click();
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("speech")));
  await expect(input).toHaveValue("plan coffee");
  await box.getByRole("button", { name: "Stop dictation" }).click();
  await input.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("plan coffee");
  await expect(input).not.toBeEditable();
  await input.press("Enter");
  await page.evaluate(() => window.dispatchEvent(new Event("finish")));
  await expect(input).toHaveValue("plan coffee tomorrow");
  await expect(input).toBeEditable();
  await input.press("End");
  await input.pressSequentially(" at noon");
  await expect(input).toHaveValue("plan coffee tomorrow at noon");
});

test("cancelling or denying speech access preserves the draft", async ({ page }) => {
  await page.goto("/");
  const box = page.locator("#home .composer");
  const input = box.locator("textarea");
  await input.fill("keep");
  const mic = box.getByRole("button", { name: "Dictate message" });
  await mic.click();
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("speech")));
  await page.keyboard.press("Escape");
  await expect(input).toHaveValue("keep");
  await mic.click();
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("speech", { detail: "denied" })));
  await expect(box.getByRole("status")).toContainText("Allow microphone");
  await expect(input).toHaveValue("keep");
});

test.describe("Brave desktop", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "brave", { value: {} });
    });
  });

  test("a disabled model shows the setting and preserves the draft", async ({ page }) => {
    await page.goto("/#chat");
    const box = page.locator("#chat .composer");
    await box.locator("textarea").fill("keep");
    await box.getByRole("button", { name: "Dictate message" }).click();
    await expect(box.getByRole("status")).toContainText("brave://settings/privacy");
    await expect(box.locator("textarea")).toHaveValue("keep");
    await expect(box.getByRole("button", { name: "Stop dictation" })).toHaveCount(0);
  });

  test("installing a model waits for another click before listening locally", async ({ page }) => {
    await page.addInitScript(() => { sessionStorage.setItem("model", "downloadable"); });
    await page.goto("/");
    const box = page.locator("#home .composer");
    const mic = box.getByRole("button", { name: "Dictate message" });
    await mic.click();
    await expect(box.getByRole("status")).toContainText("Speech model ready");
    await mic.click();
    await box.getByRole("button", { name: "Stop dictation" }).click();
    await expect(box.locator("textarea")).toHaveValue("coffee tomorrow");
  });
});
