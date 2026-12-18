import type { Code, Heading, InlineCode, List, ListItem, Paragraph, PhrasingContent, Table, Text } from "mdast";

export const text = (value: string): Text => ({ type: "text", value });
export const inline = (value: string): InlineCode => ({ type: "inlineCode", value });
export const code = (value: string, lang = "sh"): Code => ({ type: "code", lang, value });
export const heading = (value: string, depth: Heading["depth"] = 2): Heading => ({ type: "heading", depth, children: [text(value)] });
export const paragraph = (...parts: (string | PhrasingContent)[]): Paragraph => ({
  type: "paragraph", children: parts.map((part) => typeof part === "string" ? text(part) : part),
});
export const list = (items: ListItem["children"][], ordered = false): List => ({
  type: "list", ordered, children: items.map((children) => ({ type: "listItem", children })),
});
export const table = (rows: PhrasingContent[][]): Table => ({
  type: "table", children: rows.map((row) => ({
    type: "tableRow", children: row.map((cell) => ({ type: "tableCell", children: [cell] })),
  })),
});
