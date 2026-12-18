import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import Page from "../examples/composer";
import { POST } from "../examples/route-next";

afterEach(() => { vi.unstubAllGlobals(); });

test("the Quickstart takes a note from the first phrase to a confirmed receipt without a model", async () => {
  const origin = "http://localhost:3000";
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    const request = new Request(new URL(url, origin), init);
    request.headers.set("Origin", origin);
    return POST(request);
  });
  render(<Page />);
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "take a note" } });
  fireEvent.click(await screen.findByRole("button", { name: "Review" }));
  fireEvent.change(await screen.findByLabelText("Note"), { target: { value: "Call Sam" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  expect(await screen.findByText("Received: Call Sam")).toBeTruthy();
});
