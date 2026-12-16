import { expect, test } from "vitest";
import { readVisitor, visitorOf } from "./visitor";

const ID = "6f1c3c1e-8a4b-4c7e-9a52-1d2f3e4a5b6c";
const withCookie = (cookie: string) => new Request("https://demo.example/api/genui", { headers: { Cookie: cookie } });

test("a visitor with no cookie gets one for 30 days", () => {
  expect(visitorOf(new Request("https://demo.example/api/genui")).cookie).toMatch(
    /^gk_visitor=[0-9a-f-]{36}; Max-Age=2592000; Path=\/; HttpOnly; Secure; SameSite=Lax$/,
  );
});

test("a visitor's cookie is read back, and one that is not an id is replaced", () => {
  expect(visitorOf(withCookie(`theme=dark; gk_visitor=${ID}`))).toEqual({ id: ID, cookie: null });
  expect(readVisitor(withCookie(`gk_visitor=${ID}`))).toBe(ID);
  const forged = visitorOf(withCookie("gk_visitor=admin"));
  expect([forged.id === "admin", forged.cookie === null]).toEqual([false, false]);
  expect(readVisitor(withCookie("gk_visitor=admin"))).toBeNull();
});
