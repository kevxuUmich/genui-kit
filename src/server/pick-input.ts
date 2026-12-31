import { partsFor, type DrawnSpec, type KitPart } from "../core";
import type { PickInput } from "./bindings";

const SHOWS: Record<KitPart, string> = {
  title: "The name or title of the thing itself, shown large",
  line: "A short answer on one line, such as an address or a name",
  note: "A longer message the person writes to someone",
  box: "One value in a box",
  tiles: "Options that each have a second line of detail, shown as cards",
  list: "Options with no detail, or long names, shown one under another",
  segments: "Two or three options of one word each, such as yes and no, side by side",
  subtitle: "A short quiet detail that sits under the title, such as a rating, an author or an arrival time",
  total: "The amount of money the person will pay",
  row: "One background detail with its label on the left and its value on the right",
  paragraph: "A sentence or more to read",
  banner: "A photo of a place or a thing for sale, shown wide across the top",
  thumb: "A cover, a logo or a face, shown small beside the title",
  chips: "People or tags, shown as small rounded labels",
  lines: "Longer entries, shown one under another",
  rows: "Items with a name and one or two short details, such as songs, prices or tasks",
  table: "Items with three or more details that people compare in columns",
  drawn: "Items this product draws in its own special way that everyone knows and that no other option can do, such as colored code changes, a seat map or a train line with its stops",
};

export function pickInput({ name, app, does, fields }: DrawnSpec, draws: boolean): PickInput {
  const questions = Object.entries(fields).flatMap(([field, spec]) => {
    const options = partsFor(spec).filter((part) => draws || part !== "drawn").map((part) => ({ name: part, definition: SHOWS[part] }));
    return options.length > 1 ? [{ field, question: `Which part of the card shows the field "${field}" (${spec.label}) the way ${app ?? "this kind of app"} does?`, options }] : [];
  });
  return { text: JSON.stringify({ tool: name, product: app, does, fields }), questions };
}
