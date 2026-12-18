export function textOf(nodes: unknown): string {
  if (Array.isArray(nodes)) return nodes.map(textOf).join(" ");
  if (!nodes || typeof nodes !== "object") return "";
  if ("value" in nodes && typeof nodes.value === "string") return nodes.value;
  return "children" in nodes ? textOf(nodes.children) : "";
}
