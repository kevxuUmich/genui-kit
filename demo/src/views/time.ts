const TIME = /^(?:(?<hours>\d+(?:[.,]\d+)?)\s*(?:h|hrs?|hours?|horas?|heures?)\b\.?)?\s*(?:(?<minutes>\d+(?:[.,]\d+)?)\s*min\p{L}*\.?)?\s*(?:(?<seconds>\d+(?:[.,]\d+)?)\s*(?:s|secs?|seconds?)\b\.?)?$/iu;
const YEAR = /^\d{4}$/u;
const HOUR = 60;

const amount = (digits: string | undefined) => Number((digits ?? "0").replace(",", "."));

export function minutesOf(text: string): number | null {
  const found = text.trim() === "" ? undefined : TIME.exec(text.trim())?.groups;
  return found ? amount(found.hours) * HOUR + amount(found.minutes) + amount(found.seconds) / HOUR : null;
}

export function totalOf(minutes: number): string {
  const whole = Math.max(1, Math.round(minutes));
  const [hours, rest] = [Math.floor(whole / HOUR), whole % HOUR];
  return [hours > 0 ? `${String(hours)} h` : "", rest > 0 ? `${String(rest)} min` : ""].filter(Boolean).join(" ");
}

export function gapOf(from: string, to: string): string {
  const years = YEAR.test(from) && YEAR.test(to) ? Number(to) - Number(from) : 0;
  if (years <= 0) return "";
  return years === 1 ? "1 year" : `${String(years)} years`;
}
