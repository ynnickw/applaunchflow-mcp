import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const variantId = "00000000-0000-4000-8000-000000000002";

test("a read-only connection reads designs without receipts and cannot edit", async (t) => {
  const layout = { screens: [{ id: "screen-one", children: [] }] };
  t.mock.method(globalThis, "fetch", async (url: URL) =>
    Response.json(
      url.pathname.endsWith("/promovideo/load")
        ? { project: { remotion_code: { scenes: [] } } }
        : url.pathname.endsWith("/graphics")
          ? { variantId, language: "en", graphics: [{ format: "og", layout }] }
          : {
              variant_id: variantId,
              language: "en",
              mobile_layout: layout,
              tablet_layout: layout,
            },
    ),
  );
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://test.invalid", token: "synthetic-test-token" },
    { hosted: true, reader: true },
  );
  const client = new Client({ name: "reader", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  try {
    const names = (await client.listTools()).tools.map((tool) => tool.name);
    assert.deepEqual(names.sort(), [
      "editor_catalog",
      "get_capabilities",
      "get_editing_reference",
      "get_graphics",
      "get_layout",
      "get_project",
      "get_promo_video",
      "list_media",
      "list_projects",
      "list_translations",
      "list_variants",
      "preview_screenshot_set",
    ]);
    const instructions = client.getInstructions() ?? "";
    for (const name of ["edit_design", "save_design", "open_design"])
      assert.ok(!instructions.includes(name), name);
    const caps: any = await client.callTool({
      name: "get_capabilities",
      arguments: {},
    });
    const { areas, previewWorkflow } = caps.structuredContent.data;
    const listed = areas.flatMap((area: any) => area.tools);
    for (const name of ["get_layout", "get_graphics", "get_promo_video"])
      assert.ok(listed.includes(name), name);
    assert.ok(listed.every((name: string) => names.includes(name)));
    assert.doesNotMatch(JSON.stringify([areas, previewWorkflow]), /edit_design/);
    const target = { generationId: projectId, variantId, language: "en" };
    for (const name of ["get_layout", "get_graphics", "get_promo_video"]) {
      const result: any = await client.callTool({ name, arguments: target });
      assert.equal(result.isError, undefined, name);
      const text = result.content.map((c: any) => c.text ?? "").join("\n");
      assert.doesNotMatch(
        text + JSON.stringify(result.structuredContent),
        /readReceipt|synthetic-test-token|edit_design|save_design/,
        name,
      );
    }
    const phone: any = await client.callTool({
      name: "get_layout",
      arguments: { ...target, devices: ["mobile"] },
    });
    assert.deepEqual(phone.structuredContent.data.layout.mobile_layout, layout);
    assert.equal(phone.structuredContent.data.layout.tablet_layout, undefined);
    assert.equal(
      (
        await client
          .callTool({ name: "edit_design", arguments: { projectId } })
          .catch(() => ({ isError: true }))
      ).isError,
      true,
    );
  } finally {
    await client.close();
    await server.close();
  }
});
