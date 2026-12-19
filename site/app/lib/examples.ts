import config from "../../../demo/src/genui.config";
import { PACKAGE } from "./site";

export const examples = Object.values(config.actions).map(({ label, examples, fields, tool }) => ({
  label,
  phrase: examples[0],
  tool,
  fields: Object.values<{ label: string }>(fields).map((field) => field.label),
}));

export function introductionMarkdown(content: string) {
  const actions = examples.map(({ phrase, tool, fields }) => `- “${phrase}” → \`${tool}\` (${fields.join(", ")})`);
  return content
    .replace("<Pathways />", "[Quickstart](/docs) · [For agents](/llms.txt)")
    .replace("<Examples />", actions.join("\n"))
    .replace("<Install />", `\`\`\`sh\nnpm install ${PACKAGE}\n\`\`\``);
}
