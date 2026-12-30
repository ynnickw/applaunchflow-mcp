import assert from "node:assert/strict";
import test from "node:test";
import { connectTestClient } from "./test-client.js";
import { SOCIAL_FORMATS } from "./social-template-previews.js";

const project = "00000000-0000-4000-8000-000000000001";
const variant = "00000000-0000-4000-8000-000000000002";

test("App Store creatives support scoped full-layout edits and result previews through MCP", async (t) => {
  const writes: Record<string, unknown>[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (input: unknown, init?: RequestInit) => {
      if (init?.method === "POST") {
        writes.push(JSON.parse(String(init.body)));
        if (String(input).includes("/generate"))
          return Response.json({
            catalogKey: "test-catalog",
            copyOptions: {
              directions: {
                action: {
                  headline: "Save a trip",
                  subtitle: "Tap to bookmark",
                  paths: ["private.png"],
                },
              },
            },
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
      const format = new URL(String(input)).searchParams.get("format")!;
      return Response.json({
        variantId: variant,
        language: "en",
        graphics: [{ format, layout: { screens: [{ id: "screen-1" }] } }],
      });
    },
  );
  const { client, close } = await connectTestClient(
    { baseUrl: "https://dashboard.applaunchflow.com", token: "synthetic-test" },
    { hosted: true },
  );
  try {
    const tools = (await client.listTools()).tools;
    for (const format of ["app_store_header", "app_store_search"] as const) {
      assert.ok(SOCIAL_FORMATS.includes(format));
      for (const name of [
        "prepare_social_graphics_styles",
        "browse_social_templates",
        "apply_social_graphics_style",
        "get_graphics_format",
        "save_graphics_format",
        "save_graphics",
      ]) {
        assert.ok(
          JSON.stringify(
            tools.find((tool) => tool.name === name)?.inputSchema,
          ).includes(format),
          `${name} must accept ${format}`,
        );
      }
      const target = { generationId: project, variantId: variant, format };
      const layout = {
        canvasWidth: format === "app_store_header" ? 3840 : 1920,
        canvasHeight: format === "app_store_header" ? 1646 : 1280,
        screens: [
          {
            id: "screen-1",
            texts: [{ id: "title", text: "Edited headline" }],
            screenshots: [{ id: "device", image: "mobile/source.png" }],
          },
        ],
      };
      const blocked = await client.callTool({
        name: "save_graphics_format",
        arguments: { ...target, layout },
      });
      assert.equal(blocked.isError, true);
      const read = await client.callTool({
        name: "get_graphics_format",
        arguments: target,
      });
      const { readReceipt } = (
        read.structuredContent as { data: { readReceipt: string } }
      ).data;
      const result = await client.callTool({
        name: "save_graphics_format",
        arguments: { ...target, layout, readReceipt },
      });
      assert.notEqual(result.isError, true);
      assert.deepEqual(writes.at(-1), { ...target, layout });
      assert.equal(result._meta?.layoutResult, undefined);
      const preview = await client.callTool({
        name: "preview_graphics",
        arguments: target,
      });
      assert.ok(JSON.stringify(preview._meta).includes(format));
    }
    assert.equal(writes.length, 2);
    const before = writes.length;
    const prepare = (
      selectedScreenshotPaths: string[],
      brief = "New bookmarks",
    ) =>
      client.callTool({
        name: "prepare_social_graphics_styles",
        arguments: {
          generationId: project,
          primaryFormat: "app_store_search",
          selectedScreenshotPaths,
          campaign: { goal: "Feature announcement", brief },
        },
      });
    const paths = Array.from({ length: 11 }, (_, i) => i + ".png");
    for (const selection of [[], paths, ["one.png", "one.png"]])
      assert.equal((await prepare(selection)).isError, true);
    assert.equal((await prepare(["one.png"], " ")).isError, true);
    assert.equal(writes.length, before);
    assert.notEqual((await prepare(paths.slice(0, 10))).isError, true);
    const prepared = await prepare(["one.png"]);
    assert.notEqual(prepared.isError, true);
    assert.deepEqual(writes.at(-1)?.campaign, {
      goal: "Feature announcement",
      brief: "New bookmarks",
    });
    assert.deepEqual((prepared.structuredContent as any).data.copyOptions, [
      {
        copyAngle: "action",
        headline: "Save a trip",
        subtitle: "Tap to bookmark",
      },
    ]);
    const applied = await client.callTool({
      name: "apply_social_graphics_style",
      arguments: {
        generationId: project,
        catalogKey: "test-catalog",
        templateId: "social-clean",
        copyAngle: "action",
      },
    });
    assert.notEqual(applied.isError, true);
    assert.equal(writes.at(-1)?.copyAngle, "action");
    const header = await client.callTool({
      name: "prepare_social_graphics_styles",
      arguments: {
        generationId: project,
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
    await close();
  }
});
