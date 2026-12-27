import test from "node:test";
import assert from "node:assert/strict";
import { documentedSchema, syncClaudeCatalogs } from "./claude-catalogs.mjs";

test("Claude feature catalogs match the registered hosted tool contracts", async () => {
  assert.ok((await syncClaudeCatalogs({ check: true })) > 0);
});

test("Claude prose normalization never rewrites API keys or enum values", () => {
  assert.deepEqual(
    documentedSchema({
      properties: {
        pass: { description: "Pass this value", enum: ["pass", "fail"] },
      },
    }),
    {
      properties: {
        pass: { description: "Provide this value", enum: ["pass", "fail"] },
      },
    },
  );
});

const MAX_CLAUDE_BUNDLE_BYTES = 100_000;

test("Claude directory guides stay compact and omit developer commands", async () => {
  const { readdir, readFile } = await import("node:fs/promises");
  const root = new URL("../plugins/claude/", import.meta.url);
  let bytes = 0;
  for (const path of await readdir(root, { recursive: true })) {
    if (!path.endsWith(".md") && !path.endsWith(".json")) continue;
    const content = await readFile(new URL(path, root), "utf8");
    bytes += Buffer.byteLength(content);
    assert.doesNotMatch(content, /\b(?:npm|pnpm|npx|yarn)\b|\.mcp\.json|\$[A-Z_]+\b/i, path);
    if (path.startsWith("skills/") && path.endsWith(".md")) {
      assert.doesNotMatch(content, /^\s*(?:```|~~~)|\]\([^)]*#|`data\.review`/m, path);
    }
    if (path.endsWith("tool-catalog.md")) assert.doesNotMatch(content, /"\$schema"|Input schema:/);
  }
  assert.ok(bytes < MAX_CLAUDE_BUNDLE_BYTES, `Claude bundle grew to ${bytes} bytes`);
});
