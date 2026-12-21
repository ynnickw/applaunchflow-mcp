import assert from "node:assert/strict";
import test from "node:test";
import { McpServer } from "@modelcontextprotocol/server";
import type { AppLaunchFlowClient } from "./client/api.js";
import { registerLayoutTools } from "./tools/layouts.js";
import { registerGraphicsTools } from "./tools/graphics.js";
import { registerPromoVideoTools } from "./tools/promovideo.js";

test("text-only hosted clients can read a layout and pass its receipt to a matching edit", async () => {
  const previous = process.env.APPLAUNCHFLOW_MCP_REMOTE;
  process.env.APPLAUNCHFLOW_MCP_REMOTE = "1";
  try {
    const server = new McpServer({ name: "layout-test", version: "1" });
    let writes = 0;
    const layout = {
      mobileLayout: { screens: [{ id: "screen-one", children: [] }] },
    };
    const signedLayout = {
      mobile_layout: {
        screens: [
          {
            id: "screen-one",
            children: [
              {
                type: "screenshot",
                imageUrl: "https://private.test?token=read-preview-secret",
              },
            ],
          },
        ],
      },
    };
    registerLayoutTools(server, {
      credentials: {
        token: "synthetic-test-token",
        baseUrl: "http://localhost:3000",
      },
      getLayout: async (query: { sign?: boolean }) =>
        query.sign ? signedLayout : layout,
      saveLayout: async () => ({ success: true, translation: { variant_id: "var-1" } }),
      transformLayout: async (body: Record<string, unknown>) => {
        assert.equal(body.includeResultPreview, true);
        writes++;
        return { success: true, layoutResult: { revision: "saved-revision", layouts: { mobile: { imageUrl: "https://private.test?token=preview-secret" } } } };
      },
    } as unknown as AppLaunchFlowClient);
    const handlers = (
      server as unknown as {
        _registeredTools: Record<string, { handler: Function }>;
      }
    )._registeredTools;
    const target = {
      generationId: "00000000-0000-4000-8000-000000000001",
      language: "en",
    };
    const quiet = await handlers.get_layout.handler(target, {});
    assert.equal(quiet._meta?.layoutResult, undefined);
    assert.deepEqual(quiet.structuredContent.data.layout, layout);
    const read = await handlers.get_layout.handler({...target,widget:true}, {});
    const text = read.content.map((c: { text: string }) => c.text).join("\n");
    const start = text.indexOf("{\n");
    assert.notEqual(
      start,
      -1,
      "layout and receipt must be available in text fallback",
    );
    const data = JSON.parse(text.slice(start));
    assert.deepEqual(data.layout, layout);
    assert.equal(data.readReceipt, read.structuredContent.data.readReceipt);
    assert.equal(text.includes("synthetic-test-token"), false);
    assert.equal(read._meta.layoutResult.mode, "current");
    assert.doesNotMatch(JSON.stringify(read.structuredContent), /read-preview-secret/);
    assert.doesNotMatch(JSON.stringify(read.content), /read-preview-secret/);
    assert.match(JSON.stringify(read._meta.layoutResult), /read-preview-secret/);
    const saved = await handlers.save_layout.handler(
      {
        ...target,
        mobileLayout: { screens: [{ id: "screen-one", children: [] }] },
        tabletLayout: { screens: [{ id: "screen-one", children: [] }] },
      },
      {},
    );
    assert.notEqual(saved.isError, true);
    assert.equal(saved._meta.layoutResult.mode, undefined);
    assert.match(JSON.stringify(saved._meta.layoutResult), /read-preview-secret/);
    assert.doesNotMatch(JSON.stringify(saved.structuredContent), /read-preview-secret/);
    const edit = {
      ...target,
      operations: [
        {
          type: "update_node",
          target: { nodeType: "screenshot", screens: [0] },
          changes: { path: "library/screen.png" },
        },
      ],
      readReceipt: data.readReceipt,
    };
    const wrong = await handlers.transform_layout.handler(
      { ...edit, language: "de" },
      {},
    );
    assert.equal(wrong.isError, true);
    assert.equal(writes, 0);
    const result = await handlers.transform_layout.handler(edit, {});
    assert.notEqual(result.isError, true);
    assert.equal(writes, 1);
    assert.match(JSON.stringify(result.content), /Inspect the rendered image in context.*widget does not send follow-ups/);
    assert.doesNotMatch(JSON.stringify(result.content), /user can choose Review/);
    assert.equal(result._meta.layoutResult.revision, "saved-revision");
    assert.doesNotMatch(JSON.stringify(result.structuredContent), /preview-secret/);
    assert.doesNotMatch(JSON.stringify(result.content), /preview-secret/);
    const listing = await handlers.get_layout.handler(
      { generationId: target.generationId },
      {},
    );
    assert.equal(listing.structuredContent.data.readBeforeEditSatisfied, false);
    assert.equal(listing.structuredContent.data.readReceipt, undefined);
    assert.equal(listing._meta?.layoutResult, undefined);
    assert.match(
      listing.structuredContent.data.nextStep,
      /call get_layout again/,
    );
    await server.close();
  } finally {
    if (previous === undefined) delete process.env.APPLAUNCHFLOW_MCP_REMOTE;
    else process.env.APPLAUNCHFLOW_MCP_REMOTE = previous;
  }
});

test("all guarded reads expose identical edit state to text-only clients", async () => {
  const previous = process.env.APPLAUNCHFLOW_MCP_REMOTE;
  process.env.APPLAUNCHFLOW_MCP_REMOTE = "1";
  const server = new McpServer({ name: "receipt-test", version: "1" });
  try {
    const fixture = { config: { headline: "Synthetic fixture" } };
    const client = {
      credentials: {
        token: "synthetic-test-token",
        baseUrl: "http://localhost:3000",
      },
      getGraphicsFormat: async () => fixture,
      getPromoVideo: async () => fixture,
      getLayout: async () => null,
    } as unknown as AppLaunchFlowClient;
    registerGraphicsTools(server, client);
    registerPromoVideoTools(server, client);
    registerLayoutTools(server, client);
    const handlers = (
      server as unknown as {
        _registeredTools: Record<string, { handler: Function }>;
      }
    )._registeredTools;
    for (const tool of [
      "get_graphics_format",
      "get_promo_video",
    ]) {
      const result = await handlers[tool].handler(
        {
          generationId: "00000000-0000-4000-8000-000000000001",
          format: "og",
        },
        {},
      );
      const text = result.content
        .map((c: { text: string }) => c.text)
        .join("\n");
      const data = JSON.parse(text.slice(text.indexOf("{\n")));
      assert.deepEqual(data, result.structuredContent.data, tool);
      assert.ok(data.readReceipt, tool);
      assert.deepEqual(data.config, fixture.config);
      assert.equal(text.includes("synthetic-test-token"), false);
    }
    const missing = await handlers.get_layout.handler(
      {
        generationId: "00000000-0000-4000-8000-000000000001",
        language: "en",
      },
      {},
    );
    assert.equal(missing.structuredContent.data.readReceipt, undefined);
    assert.equal(missing.structuredContent.data.readBeforeEditSatisfied, false);
  } finally {
    await server.close();
    if (previous === undefined) delete process.env.APPLAUNCHFLOW_MCP_REMOTE;
    else process.env.APPLAUNCHFLOW_MCP_REMOTE = previous;
  }
});
