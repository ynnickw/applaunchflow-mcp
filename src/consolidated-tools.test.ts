import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { AppLaunchFlowApiError } from "./client/api.js";
import { CONSOLIDATED_SPECS } from "./canonical-catalog.js";
import { createAppLaunchFlowServer } from "./index.js";
import { WORKFLOW_GUIDE_RESOURCE } from "./resources/data.js";
import { currentToolNames } from "./tool-names.js";
import { operation } from "./tools/design-operations.js";
import { fail } from "./tools/utils.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const variantId = "00000000-0000-4000-8000-000000000002";

async function connect(options: { hosted: boolean; reader?: boolean }) {
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://test.invalid", token: "fixture" },
    options,
  );
  const client = new Client({ name: "consolidated", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return {
    client,
    call: async (name: string, args: Record<string, unknown>) =>
      (await client.callTool({ name, arguments: args })) as any,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

test("every merged option documents its fields and explains wrong input", async (t) => {
  const bodies: any[] = [];
  t.mock.method(globalThis, "fetch", async (_url: URL, init?: RequestInit) => {
    if (init?.body) bodies.push(JSON.parse(String(init.body)));
    return Response.json({ variant: { id: variantId } });
  });
  const session = await connect({ hosted: true });
  try {
    const { tools } = await session.client.listTools();
    for (const spec of CONSOLIDATED_SPECS) {
      const tool = tools.find(({ name }) => name === spec.name)!;
      const properties = tool.inputSchema.properties as Record<string, any>;
      assert.deepEqual(
        properties[spec.selector].enum,
        Object.keys(spec.options),
        spec.name,
      );
      for (const line of tool.description!.split("\n- ").slice(1)) {
        const [, option, fields] =
          /^(\w+):[\s\S]*?(?: Fields: ([\w*, ]+)\.)?$/.exec(line) ?? [];
        assert.ok(option && option in spec.options, `${spec.name}: ${line}`);
        for (const field of fields?.split(", ") ?? [])
          assert.ok(
            field.replace("*", "") in properties,
            `${spec.name} ${option} ${field}`,
          );
      }
    }
    const missing = await session.call("manage_variant", {
      action: "rename",
      projectId,
    });
    assert.equal(missing.isError, true);
    assert.match(missing.content[0].text, /rename needs .*variantId/);
    const foreign = await session.call("manage_variant", {
      action: "set_active",
      projectId,
      variantId,
      contentType: "screenshots",
      label: "x",
    });
    assert.match(foreign.content[0].text, /does not use label/);
    assert.equal(bodies.length, 0);
    const duplicate = await session.call("manage_variant", {
      action: "duplicate",
      projectId,
      variantId,
    });
    assert.equal(duplicate.isError, undefined, duplicate.content[0].text);
    assert.equal(bodies.length, 1);
  } finally {
    await session.close();
  }
});

test("dashboard widgets keep the two member tools they call", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ assets: [], projectId, truncated: false }),
  );
  const session = await connect({ hosted: true });
  try {
    const { tools } = await session.client.listTools();
    for (const name of ["list_assets", "get_promo_video_generation"]) {
      const tool = tools.find((item) => item.name === name)!;
      assert.deepEqual((tool._meta?.ui as any).visibility, ["app"], name);
      assert.equal(tool._meta?.["openai/widgetAccessible"], true, name);
      assert.match(tool.description!, /^App-only: /);
    }
    const listed = await session.call("list_assets", { projectId });
    assert.equal(listed.isError, undefined, listed.content[0].text);
    assert.ok(listed._meta.assetList);
  } finally {
    await session.close();
  }
});

test("dashboard errors name tools that exist", () => {
  assert.equal(
    currentToolNames("Use list_fonts or list_source_screenshots."),
    "Use list_media kind fonts or list_media kind source_screenshots.",
  );
  const text = fail(
    new AppLaunchFlowApiError("Unknown font. Check list_fonts.", 422, {
      error: "Unknown font. Check list_fonts.",
    }),
  ).content[0].text;
  assert.match(text, /list_media kind fonts/);
});

test("nothing an agent reads names a tool that no longer exists", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ templates: [], items: [] }),
  );
  const wrappers = new Set(CONSOLIDATED_SPECS.map(({ name }) => name));
  const actions = new Set<string>(
    operation.options.map((option) => option.shape.action.value),
  );
  const retired = [
    "get_layout",
    "save_layout",
    "transform_layout",
    "preview_layout",
    "screenshot_draft",
    "get_graphics",
    "get_graphics_format",
    "save_graphics",
    "save_graphics_format",
    "get_promo_video",
    "update_promo_video",
    "compare_screenshot_designs",
    "review_screenshot_design",
    "readReceipt",
    ...CONSOLIDATED_SPECS.flatMap(({ options }) =>
      Object.values(options).filter(
        (name) => !wrappers.has(name) && !(name in options) && !actions.has(name),
      ),
    ),
  ];
  const stale = new RegExp(`(?<![\\w/.-])(?:${retired.join("|")})(?!\\w)`, "g");
  const check = (source: string, text: string) =>
    assert.deepEqual([...new Set(text.match(stale) ?? [])], [], source);
  const session = await connect({ hosted: true });
  try {
    const { client } = session;
    check("instructions", client.getInstructions() ?? "");
    const { tools } = await client.listTools();
    for (const tool of tools)
      if (tool._meta?.["openai/visibility"] !== "private")
        check(tool.name, JSON.stringify([tool.description, tool.inputSchema]));
    const names = new Set(tools.map(({ name }) => name));
    for (const { name, preferredSteps } of WORKFLOW_GUIDE_RESOURCE.workflows)
      for (const step of preferredSteps)
        assert.ok(names.has(step), `${name}: ${step}`);
    const caps = await session.call("get_capabilities", { projectId });
    check("get_capabilities", JSON.stringify(caps.structuredContent));
    const { prompts } = await client.listPrompts();
    check("prompts", JSON.stringify(prompts));
    for (const uri of (await client.listResources()).resources
      .map((resource) => resource.uri)
      .filter((uri) => !uri.startsWith("ui://"))) {
      const { contents } = await client.readResource({ uri });
      check(uri, JSON.stringify(contents));
    }
  } finally {
    await session.close();
  }
  for (const plugin of ["claude", "antigravity"]) {
    const root = new URL(
      `../plugins/${plugin}/skills/applaunchflow/`,
      import.meta.url,
    );
    for (const file of await readdir(root, { recursive: true }))
      if (file.endsWith(".md"))
        check(
          `${plugin}/${file}`,
          (await readFile(new URL(file, root), "utf8")).replace(
            /^A read-only connection .*$/gm,
            "",
          ),
        );
  }
});
