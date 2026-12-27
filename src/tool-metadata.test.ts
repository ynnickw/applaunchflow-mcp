import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";
import { TOOL_ANNOTATIONS } from "./tool-metadata.js";
import { buildCapabilities } from "./tools/capabilities.js";

test("all registered tools expose submission safety metadata and output schemas", async () => {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const server = createAppLaunchFlowServer(
    {
      baseUrl: "https://dashboard.applaunchflow.com",
      token: "test-token",
    },
    { hosted: true },
  );
  const client = new Client({ name: "metadata-test", version: "1.0.0" });

  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const { tools } = await client.listTools();
    assert.equal(tools.length, 121);
    for (const name of [
      "list_projects", "get_project", "list_assets", "list_variants",
      "get_layout", "save_layout", "transform_layout", "list_translations",
      "inspect_design", "open_design", "save_design", "edit_design",
      "review_screenshot_design", "review_design",
    ]) {
      const tool = tools.find((entry) => entry.name === name);
      assert.ok(tool, name);
      assert.equal(tool._meta?.["openai/outputTemplate"], undefined, name);
      assert.equal((tool._meta?.ui as {resourceUri?: string})?.resourceUri, undefined, name);
    }
    const visible = tools.filter((tool) => tool._meta?.["openai/visibility"] !== "private");
    const response = await client.callTool({ name: "get_capabilities", arguments: {} });
    const caps = (response.structuredContent as {data: unknown}).data as ReturnType<typeof buildCapabilities> & {serverVersion: string};
    assert.equal(caps.serverVersion, createRequire(import.meta.url)("../package.json").version);
    const listedInCapabilities = new Set(caps.areas.flatMap((a) => a.tools));
    assert.deepEqual(
      [...listedInCapabilities].sort(),
      visible.map((tool) => tool.name).sort(),
      "get_capabilities must list all and only model-facing tools",
    );
    assert.equal(
      tools.find((tool) => tool.name === "replace_asset")?.annotations
        ?.destructiveHint,
      true,
    );
    assert.equal(
      tools.find((tool) => tool.name === "delete_assets")?.annotations
        ?.destructiveHint,
      true,
    );
    for (const removed of ["restore_assets", "manage_asset_library"])
      assert.equal(
        tools.some((tool) => tool.name === removed),
        false,
      );
    const applyPromo = tools.find(
      (tool) => tool.name === "apply_promo_video_candidate",
    );
    assert.equal(applyPromo?.annotations?.destructiveHint, true);
    assert.equal(applyPromo?.annotations?.readOnlyHint, false);
    const preparePromo = tools.find(
      (tool) => tool.name === "generate_promo_video",
    );
    assert.equal(preparePromo?.annotations?.destructiveHint, false);
    assert.deepEqual(
      tools.map((tool) => tool.name).sort(),
      Object.keys(TOOL_ANNOTATIONS).sort(),
    );

    const workflowDirective = /\b(?:always call|never call|do not call|askuserquestion|read before|do not ask|you must|you should)\b/i;
    const otherToolReference = new RegExp(`\\b(?:${tools.map(tool => tool.name).join("|")})\\b`);
    for (const tool of tools) {
      assert.deepEqual(tool.annotations, { ...TOOL_ANNOTATIONS[tool.name], title: tool.title });
      if (
        [
          "edit_design","preview_design","preview_layout","preview_screenshot_set",
          "view_review_snapshot",
  "compare_screenshot_designs",
  "review_screenshot_design",
          "view_screenshot",
          "preview_promo_video",
          "preview_editor_catalog",
        ].includes(tool.name)
      ) {
        assert.equal(tool.outputSchema, undefined);
      } else {
        assert.equal(tool.outputSchema?.type, "object");
      }
      assert.ok(tool.title, `${tool.name} must have a title`);
      assert.ok(tool.description, `${tool.name} must have a description`);
      assert.doesNotMatch(tool.description!, workflowDirective, tool.name);
      assert.doesNotMatch(tool.description!, otherToolReference, tool.name);
      assert.deepEqual(
        (
          tool._meta?.securitySchemes as Array<{ type: string }> | undefined
        )?.map((scheme) => scheme.type),
        ["oauth2"],
      );
    }
    assert.equal(
      client.getServerVersion()?.version,
      (createRequire(import.meta.url)("../package.json") as { version: string })
        .version,
    );
  } finally {
    await client.close();
    await server.close();
  }
});

test("project creation advertises public App Store access in both transports", async () => {
  for (const hosted of [false, true]) {
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    const server = createAppLaunchFlowServer(
      {
        baseUrl: "https://dashboard.applaunchflow.com",
        token: "test-token",
      },
      { hosted },
    );
    const client = new Client({ name: "project-import-metadata-test", version: "1.0.0" });
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const { tools } = await client.listTools();
      const createProject = tools.find((tool) => tool.name === "create_project");
      assert.deepEqual(createProject?.annotations, {
        title: "Create Project",
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      });
      assert.ok(createProject?.inputSchema.properties?.appStore);
      assert.ok(createProject?.inputSchema.properties?.appName);
      assert.equal(
        tools.find((tool) => tool.name === "list_projects")?.annotations?.openWorldHint,
        false,
      );
    } finally {
      await client.close();
      await server.close();
    }
  }
});

test("hosted tools emit privacy-safe structured outcome logs", async () => {
  const api = createServer((request, response) => {
    if (request.url === "/api/v1/projects") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ projects: [] }));
      return;
    }
    if (request.url?.startsWith("/api/v1/projects/")) {
      response.writeHead(500, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "synthetic backend failure" }));
      return;
    }
    response.writeHead(404).end();
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  const address = api.address() as AddressInfo;
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const server = createAppLaunchFlowServer({
    baseUrl: `http://127.0.0.1:${address.port}`,
    token: "secret-test-token",
  });
  const client = new Client({ name: "logging-test", version: "1.0.0" });
  const logs: string[] = [];
  const originalLog = console.log;
  const originalWarn = console.warn;
  console.log = (...args: unknown[]) => logs.push(args.map(String).join(" "));
  console.warn = console.log;

  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const result = await client.callTool({
      name: "list_projects",
      arguments: {},
    });
    assert.equal(result.isError, undefined);
    const failed = await client.callTool({
      name: "get_project",
      arguments: { projectId: "00000000-0000-4000-8000-000000000001" },
    });
    assert.equal(failed.isError, true);

    assert.equal(logs.length, 2);
    const entries = logs.map(
      (line) => JSON.parse(line) as Record<string, unknown>,
    );
    assert.deepEqual(
      entries.map(({ event, tool, outcome }) => ({ event, tool, outcome })),
      [
        { event: "mcp_tool", tool: "list_projects", outcome: "success" },
        { event: "mcp_tool", tool: "get_project", outcome: "error" },
      ],
    );
    assert.equal(
      entries.every((entry) => typeof entry.durationMs === "number"),
      true,
    );
    assert.equal(
      logs.some((line) => line.includes("secret-test-token")),
      false,
    );
    assert.equal(
      logs.some((line) => line.includes("synthetic backend failure")),
      false,
    );
  } finally {
    console.log = originalLog;
    console.warn = originalWarn;
    await client.close();
    await server.close();
    await new Promise<void>((resolve, reject) =>
      api.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
