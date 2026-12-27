import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";
import { LAYOUT_RESULT_URI } from "./ui/layout-result.js";

test("social reads and saves stay quiet and only explicit preview renders signed layouts", async (t) => {
  const projectId = "00000000-0000-4000-8000-000000000001";
  const variantId = "00000000-0000-4000-8000-000000000002";
  const layout = {
    screens: [{ id: "saved" }],
    image: "https://example.com/private-signed-image",
  };
  let previewFails = false;
  let saves = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      if (init?.method === "POST") {
        assert.equal(
          new Headers(init.headers).get("X-AppLaunchFlow-Frame-Policy"),
          "modern",
        );
        saves++;
        return Response.json({ success: true, variantId });
      }
      if (previewFails)
        return Response.json({ error: "unavailable" }, { status: 403 });
      assert.equal(url.pathname, "/api/v1/graphics");
      return Response.json({
        variantId,
        language: "de",
        graphics: [
          { format: "og", layout },
          { format: "instagram_story", layout },
        ],
      });
    },
  );
  const server = createAppLaunchFlowServer({
    baseUrl: "https://dashboard.applaunchflow.com",
    token: "test",
  });
  const client = new Client({ name: "graphics-result-test", version: "1" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  await client.connect(ct);
  try {
    const listed = await client.listTools();
    assert.equal(
      listed.tools.find((t) => t.name === "get_layout")?._meta?.ui,
      undefined,
    );
    for (const name of ["save_layout", "transform_layout"])
      assert.equal(
        listed.tools.find((t) => t.name === name)?._meta?.ui,
        undefined,
      );
    for (const name of [
      "get_graphics",
      "get_graphics_format",
      "save_graphics",
      "save_graphics_format",
      "transform_graphics",
    ]) {
      assert.equal(
        listed.tools.find((t) => t.name === name)?._meta?.ui,
        undefined,
      );
    }
    assert.equal(
      (
        listed.tools.find((t) => t.name === "preview_graphics")?._meta
          ?.ui as any
      ).resourceUri,
      LAYOUT_RESULT_URI,
    );
    const readAll = await client.callTool({
      name: "get_graphics",
      arguments: { generationId: projectId, variantId },
    });
    assert.equal(readAll._meta?.layoutResult, undefined);
    const readOne = await client.callTool({
      name: "get_graphics_format",
      arguments: { generationId: projectId, variantId, format: "og" },
    });
    assert.equal(readOne._meta?.layoutResult, undefined);
    const preview = await client.callTool({
      name: "preview_graphics",
      arguments: { generationId: projectId, variantId, format: "og" },
    });
    assert.equal((preview._meta?.layoutResult as any)?.mode, "current");
    assert.deepEqual(
      Object.keys((preview._meta?.layoutResult as any)?.layouts ?? {}),
      ["og"],
    );
    const single = await client.callTool({
      name: "save_graphics_format",
      arguments: {
        generationId: projectId,
        variantId,
        format: "og",
        layout: { screens: [] },
      },
    });
    assert.equal(single.isError, undefined);
    assert.equal(single._meta?.layoutResult, undefined);
    assert.doesNotMatch(
      JSON.stringify(single.structuredContent) + JSON.stringify(single.content),
      /private-signed-image/,
    );
    const args = {
      generationId: projectId,
      variantId,
      socialTemplateId: "social-bold",
      socialPrimaryFormat: "instagram_story",
      graphics: [
        { format: "og", layout: {} },
        { format: "instagram_story", layout: {} },
      ],
    };
    const full = await client.callTool({
      name: "save_graphics",
      arguments: args,
    });
    assert.equal(full._meta?.layoutResult, undefined);
    previewFails = true;
    const failedPreview = await client.callTool({
      name: "save_graphics",
      arguments: args,
    });
    assert.equal(failedPreview.isError, undefined);
    assert.equal(failedPreview._meta?.layoutResult, undefined);
    assert.equal(saves, 3);
  } finally {
    await client.close();
    await server.close();
  }
});
