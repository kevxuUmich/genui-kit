import type { Effects, JsonObject, JsonValue } from "@kevinxu-cmd/genui-kit";

export type PaymentFields = { recipient?: JsonValue; amount?: JsonValue; note?: JsonValue };

export function dollars(value: string): string | null {
  return /^(?:\d{1,9}(?:\.\d{0,2})?|\.\d{1,2})$/u.test(value) && Number(value) > 0 ? value : null;
}

export function readPayment(text: string): PaymentFields {
  const request = text.trim().replace(/\s+(?:on|with|via|using) venmo\b/iu, "").replace(/[.!?]$/u, "");
  const [head = "", note = ""] = request.split(/\s+for\s+(.+)/iu);
  const amounts = [...head.matchAll(/(?:^|\s)\$?(\d[\d,.]*|\.\d+)(?:\s+(?:dollars?|usd))?(?=\s|$)/giu)];
  const amount = amounts.length === 1 ? amounts[0] : undefined;
  const raw = amount?.[1] ?? "";
  const value = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/u.test(raw) ? raw.replaceAll(",", "") : raw;
  const recipient = head.replace(amount?.[0] ?? "", "").replace(/^(?:please\s+)?(?:venmo|pay|send)(?:\s+money)?\b/iu, "")
    .trim().replace(/^to\s+/iu, "").trim();
  return { recipient: /^@?\p{L}[\p{L}\d ._'-]*$/u.test(recipient) && !/^to$/iu.test(recipient) ? recipient : "", amount: dollars(value), note };
}

export function paymentEffects({ recipient, amount }: JsonObject): Effects {
  if (typeof recipient !== "string" || typeof amount !== "string" || dollars(amount) === null) throw new Error("The payment cannot be read.");
  return { money: { amount: Number(amount), currency: "USD" }, reaches: [{ id: recipient, label: recipient }] };
}

export function describe(patch: JsonObject): string {
  return patch.amount === null ? "Enter a positive dollar amount with up to two decimal places." : "";
}
