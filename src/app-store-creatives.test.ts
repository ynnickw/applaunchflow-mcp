import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";
import { SOCIAL_FORMATS, isSocialFormat } from "./social-template-previews.js";

const project = "00000000-0000-4000-8000-000000000001";
const variant = "00000000-0000-4000-8000-000000000002";

test("App Store creatives support scoped full-layout edits and pickers through canonical MCP tools", async (t) => {
  const writes: Record<string, unknown>[] = [];
  const revisions = new Map<string, unknown>();
  t.mock.method(
    globalThis,
    "fetch",
    async (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input));
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      if (url.pathname === "/api/v1/designs/revisions") {
        const key = `${body.sessionId}:${body.revision}`;
        if ("snapshot" in body) {
          revisions.set(key, body.snapshot);
          return Response.json({ saved: true });
        }
        return Response.json({ snapshot: revisions.get(key) });
      }
      if (url.pathname.endsWith("/screenshots/preview"))
        return Response.json({
          previewId: "a".repeat(64),
          status: "ready",
          image: "/9j/2Q==",
          screens: [0],
        });
      if (init?.method === "POST") {
        writes.push(body);
        if (String(input).includes("/generate"))
          return Response.json({
            catalogKey: "test-catalog",
            templatePayloads: { "social-clean": {} },
          });
        return Response.json({ success: true, variantId: variant });
      }
      if (String(input).includes("template-catalog"))
        return Response.json({
          templateLayoutsByFormat: {
            app_store_header: { "social-clean": { screens: [] } },
          },
        });
      const format = url.searchParams.get("format")!;
      return Response.json({
        variantId: variant,
        language: "en",
        graphics: [
          {
            format,
            layout: {
              template: "social-clean",
              canvasWidth: format === "app_store_header" ? 3840 : 1920,
              canvasHeight: format === "app_store_header" ? 1646 : 1280,
              backgroundColor: "#111111",
              screens: [{ id: "screen-1", index: 0, screenType: 0, screenshots: [], texts: [] }],
            },
          },
        ],
      });
    },
  );
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://dashboard.applaunchflow.com", token: "synthetic-test" },
    { hosted: true },
  );
  const client = new Client({ name: "store-creatives-test", version: "1" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  await client.connect(ct);
  try {
    const tools = (await client.listTools()).tools;
    for (const format of ["app_store_header", "app_store_search"] as const) {
      assert.ok(isSocialFormat(format));
      assert.ok(SOCIAL_FORMATS.includes(format));
      for (const name of [
        "prepare_social_graphics_styles",
        "browse_social_templates",
        "apply_social_graphics_style",
      ]) {
        assert.ok(
          JSON.stringify(
            tools.find((tool) => tool.name === name)?.inputSchema,
          ).includes(format),
          `${name} must accept ${format}`,
        );
      }
      const opened: any = await client.callTool({
        name: "open_design",
        arguments: {
          projectId: project,
          kind: "graphics",
          variantId: variant,
          language: "en",
          format,
        },
      });
      assert.equal(opened.isError, undefined);
      const { sessionId, revision } = opened.structuredContent.data;
      const edited: any = await client.callTool({
        name: "edit_design",
        arguments: {
          projectId: project,
          sessionId,
          revision,
          preview: "none",
          operations: [
            {
              action: "add_node",
              screen: 0,
              nodeType: "badge",
              node: { id: "b1", text: "NEW", size: 100, position: { x: 100, y: 100 } },
            },
          ],
        },
      });
      assert.equal(edited.isError, undefined);
      const saved: any = await client.callTool({
        name: "save_design",
        arguments: {
          projectId: project,
          sessionId,
          revision: edited.structuredContent.data.revision,
          target: opened.structuredContent.data.target,
        },
      });
      assert.equal(saved.isError, undefined);
      assert.equal(writes.at(-1)?.format, format);
    }
    assert.equal(writes.length, 2);
    const before = writes.length;
    const invalid = await client.callTool({
      name: "prepare_social_graphics_styles",
      arguments: {
        projectId: project,
        primaryFormat: "app_store_search",
        selectedScreenshotPaths: ["one.png"],
      },
    });
    assert.equal(invalid.isError, true);
    assert.equal(writes.length, before);
    const header = await client.callTool({
      name: "prepare_social_graphics_styles",
      arguments: {
        projectId: project,
        primaryFormat: "app_store_header",
        selectedScreenshotPaths: ["one.png"],
      },
    });
    assert.notEqual(header.isError, true);
    assert.deepEqual(writes.at(-1)?.selectedScreenshotPaths, ["one.png"]);
    assert.equal(header._meta?.socialGraphicsPicker, undefined);
    assert.equal(
      (header.structuredContent as any).data.primaryFormat,
      "app_store_header",
    );
    assert.equal(
      (header.structuredContent as any).data.displayTool,
      "browse_social_templates",
    );
  } finally {
    await client.close();
    await server.close();
  }
});
