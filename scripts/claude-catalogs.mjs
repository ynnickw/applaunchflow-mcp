import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "../build/index.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const skillReferences = (plugin) =>
  path.join(root, "plugins", plugin, "skills/applaunchflow/references");

const catalogProse = (text) =>
  text.replace(/\bPass\b/g, "Provide").replace(/\bpass\b/g, "provide");

export function documentedSchema(value) {
  if (Array.isArray(value)) return value.map(documentedSchema);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      key === "description" && typeof item === "string"
        ? catalogProse(item)
        : documentedSchema(item),
    ]),
  );
}

export async function syncClaudeCatalogs({ check = false } = {}) {
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://invalid.local", token: "synthetic-catalog-check" },
    { hosted: true },
  );
  const client = new Client({ name: "claude-catalog-check", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([server.connect(a), client.connect(b)]);
    const tools = new Map(
      (await client.listTools()).tools
        .filter((tool) => tool._meta?.["openai/visibility"] !== "private" &&
          (tool._meta?.ui?.visibility?.includes("model") ?? true))
        .map((tool) => [tool.name, tool]),
    );
    let count = 0;
    for (const plugin of ["claude", "antigravity"]) {
      const references = skillReferences(plugin);
      const guide = path.join(references, "custom-screenshots.md");
      const prose = await fs.readFile(guide, "utf8");
      const { HOSTED_SCREENSHOT_GUIDANCE } = await import("../build/tools/creative-flow.js");
      const section = "<!-- hosted-flow -->\n" + HOSTED_SCREENSHOT_GUIDANCE + "\n<!-- /hosted-flow -->";
      const expectedGuide = prose.includes("<!-- hosted-flow -->")
        ? prose.replace(/<!-- hosted-flow -->[\s\S]*?<!-- \/hosted-flow -->/, () => section)
        : prose.replace(/^(# [^\n]+)/, (_, title) => title + "\n\n" + section);
      if (check) assert.ok(prose.includes(section), "Stale hosted flow in " + guide);
      else await fs.writeFile(guide, expectedGuide);
      const documented = new Set();
      for (const entry of await fs.readdir(references, {
        withFileTypes: true,
      })) {
        if (!entry.isDirectory()) continue;
        const file = path.join(references, entry.name, "tool-catalog.md");
        const source = await fs.readFile(file, "utf8");
        const names = [...source.matchAll(/^## (\w+)$/gm)].map(
          (match) => match[1],
        );
        assert.ok(names.length, `Missing tool owners in ${file}`);
        const sections = names.map((name) => {
          const tool = tools.get(name);
          assert.ok(tool, `Unknown or private documented tool ${name}`);
          documented.add(name);
          if (plugin === "claude") {
            const fields = tool.inputSchema.required ?? [];
            const inputs = fields.length
              ? " (" + fields.join(", ") + ")"
              : "";
            return "## " + name + "\n\n" + tool.title + inputs + "\n";
          }
          return `## ${name}\n\n${catalogProse(tool.description || tool.title)}\n\nInput schema:\n\n\`\`\`json\n${JSON.stringify(documentedSchema(tool.inputSchema), null, 2)}\n\`\`\`\n`;
        });
        const header = plugin === "claude"
          ? "# " + entry.name + " tools\n\nRequired fields appear in parentheses. See the live tool for options and conditional inputs."
          : source
          .slice(0, source.indexOf("\n## "))
          .trimEnd()
          .replace(
            /npm run sync:plugin-skills/g,
            "npm run sync:claude-catalogs",
          );
        const expected = `${header}\n\n${sections.join("\n")}`;
        if (check)
          assert.equal(
            source,
            expected,
            `Stale catalog ${file}; run npm run sync:claude-catalogs`,
          );
        else await fs.writeFile(file, expected);
        count += names.length;
      }
      assert.deepEqual(
        [...documented].sort(),
        [...tools.keys()].sort(),
        `${plugin} catalogs must cover all agent-facing tools`,
      );
    }
    return count;
  } finally {
    await client.close();
    await server.close();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  console.log(
    `${await syncClaudeCatalogs({ check: process.argv.includes("--check") })} Claude and Antigravity tool references ${process.argv.includes("--check") ? "verified" : "synchronized"}.`,
  );
}
