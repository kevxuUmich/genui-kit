const LICENSE = /Copyright|SPDX-License-Identifier/;
const ALLOWED = [
  /^\s*eslint(-disable|-enable)?(-next-line|-line)?\s/,
  /^\s*@ts-expect-error\s/,
  /^\/\s*<reference\s/,
  /^\s*https:\/\/\S+\s*$/,
];

export default {
  meta: {
    type: "suggestion",
    schema: [],
    messages: {
      comment:
        "Say it in a name, a type or a test. Comments go stale and the next agent copies them. The only comments are a license header, a bare https link to an outside bug or spec, and eslint or TypeScript directives.",
    },
  },
  create(context) {
    return {
      Program() {
        const { sourceCode } = context;
        for (const comment of sourceCode.getAllComments()) {
          if (comment.type === "Shebang") continue;
          const before = sourceCode.getTokenBefore(comment, { includeComments: true });
          const atTop = !before || before.type === "Shebang";
          if (atTop && comment.type === "Block" && LICENSE.test(comment.value)) continue;
          if (ALLOWED.some((pattern) => pattern.test(comment.value))) continue;
          context.report({ loc: comment.loc, messageId: "comment" });
        }
      },
    };
  },
};
