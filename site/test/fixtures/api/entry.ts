export { plus } from "./math";
export type Point = { x: number; y?: string };
export const LIMIT = 3;
export function shout(text: string, times = 1): string {
  return text.repeat(times).toUpperCase();
}
export class Oops extends Error {
  readonly code = 1;
}
