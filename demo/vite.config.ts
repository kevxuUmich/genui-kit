import { readFileSync, writeFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { viteAliases } from "./aliases.ts";
import { paceFile, recorded, sameOrigin } from "./src/pace/take.ts";

const page = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const pages = process.env.GENUI_HARNESS === "1" ? { index: page("index.html"), harness: page("harness.html") } : { index: page("index.html") };

async function bodyOf(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks).toString("utf8");
}

function paceRecorder(): Plugin {
  return {
    name: "genui-kit-pace",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__pace", (request, response) => {
        if (request.method !== "POST" || !sameOrigin(request.headers.origin, request.headers.host)) {
          response.statusCode = request.method === "POST" ? 403 : 405;
          response.end();
          return;
        }
        bodyOf(request)
          .then((body) => {
            writeFileSync(page("src/scenes/pace.json"), paceFile(recorded(body, new Date())));
            response.statusCode = 204;
            response.end();
          })
          .catch((error: unknown) => {
            response.statusCode = 400;
            response.end(error instanceof Error ? error.message : "That pace could not be read.");
          });
      });
    },
  };
}

const theme = readFileSync(page("src/tokens.css"), "utf8");
const rootTokens = /:root\s*\{([^}]+)\}/u.exec(theme)?.[1] ?? "";
const tokens = new Set([...rootTokens.matchAll(/^\s*(--[\w-]+):/gmu)].map(([, name]) => name));

const sharedZod = { find: /^zod\/mini$/u, replacement: "zod" };
const reactChunk = { name: "react", test: /node_modules\/(react|react-dom|scheduler)\//u };

export default defineConfig(({ mode }) => ({
  publicDir: mode === "static" ? "static/public" : "public",
  resolve: { alias: [...viteAliases, sharedZod] },
  css: {
    postcss: {
      plugins: [{
        postcssPlugin: "inline-demo-card-tokens",
        Once(root) {
          const file = root.source?.input.file;
          if (!file?.startsWith(page("cards/")) || !file.endsWith("card.css")) return;
          const aliases = new Map<string, string>();
          root.walkDecls(/^--/u, (decl) => {
            const token = /^var\((--[\w-]+),.*\)$/u.exec(decl.value)?.[1];
            if (token && tokens.has(token)) {
              aliases.set(decl.prop, `var(${token})`);
              decl.remove();
            }
          });
          root.walkDecls((decl) => {
            decl.value = decl.value.replace(/var\((--[\w-]+)\)/gu, (ref, name: string) => aliases.get(name) ?? ref);
          });
        },
      }],
    },
  },
  plugins: [paceRecorder(), react(), mode !== "static" && cloudflare()],
  environments: {
    client: {
      build: {
        modulePreload: { polyfill: false },
        assetsInlineLimit: 0,
        cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5"],
        ...(mode === "static" ? { outDir: "dist/static" } : {}),
        rolldownOptions: {
          input: mode === "static" ? { index: page("index.html") } : pages,
          output: { codeSplitting: { groups: [reactChunk] } },
        },
      },
    },
  },
}));
