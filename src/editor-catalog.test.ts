import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { SUPPORTED_DEVICES } from "./resources/data.js";
import { getEditorReference } from "./resources/editor-reference.js";
import { createAppLaunchFlowServer, SERVER_INSTRUCTIONS } from "./index.js";
import { queryEditorCatalog } from "./tools/editor-catalog.js";

test("editor catalog covers 3D devices, 100/200 handhelds, 182 vector elements, 31 curated elements, social proof, spotlights and settings", () => {
  const overview = queryEditorCatalog({ section: "overview" }) as any;
  assert.equal(overview.summary.devices3dModels, 7);
  assert.equal(overview.summary.handheldCalibratedPoses, 100);
  assert.equal(overview.summary.handheldOrientedVariants, 200);
  assert.equal(overview.summary.vectorDesignElements, 182);
  assert.equal(overview.summary.curatedIllustrationElements, 31);
  assert.equal(overview.summary.socialProofPresentations, 9);
  assert.equal(overview.summary.visualContactSheets, 14);

  const handheldIphone = queryEditorCatalog({
    section: "handheld_devices",
    family: "iphone",
    appearance: "normal",
  }) as any;
  assert.equal(handheldIphone.items.length, 12);
  const pose34 = handheldIphone.items.find((f: any) => f.poseNumber === 34);
  assert.equal(pose34.orientation, "top-hanging");
  assert.equal(pose34.variant3D, "handheld-82yepb");
  assert.equal(pose34.mirroredVariant3D, "handheld-82yepb-mirrored");

  const arrows = queryEditorCatalog({
    section: "design_elements",
    category: "arrows",
  }) as any;
  assert.equal(arrows.totalMatched, 58);

  const curated = queryEditorCatalog({
    section: "curated_elements",
    category: "data-finance",
  }) as any;
  assert.equal(curated.totalMatched, 7);

  const d3 = queryEditorCatalog({ section: "3d_devices" }) as any;
  assert.equal(d3.models.length, 7);
  const phone = d3.models.find((model: any) => model.modelId === "iphone-17-pro");
  assert.equal(phone.label, "iPhone 18 Pro Max");
  assert.equal(phone.editorLabel, "iPhone 18 Pro Max");
  const resource = SUPPORTED_DEVICES.models3D.find((model) => model.modelId === phone.modelId);
  assert.equal(resource?.label, phone.label);
  assert.equal(resource?.editorLabel, phone.editorLabel);
  assert.equal(d3.tvFrame.tvId, "tv-flat");
  assert.ok(d3.placementRecipes.length >= 7);

  const proof = queryEditorCatalog({ section: "social_proof" }) as any;
  assert.equal(proof.presentations.length, 9);

  const settings = queryEditorCatalog({ section: "settings_and_backgrounds" }) as any;
  assert.equal(settings.customPhoneFormats.length, 8);
});

test("preview_editor_catalog fetches contact sheets and mirrored handheld thumbnails as MCP image content", async () => {
  const seenPaths: string[] = [];
  const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const fakeWebp = Buffer.from("RIFF0000WEBP");

  const httpServer = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
    seenPaths.push(path);
    if (path === "/catalog-sheets/handheld-iphone-normal.jpg") {
      res.writeHead(200, { "content-type": "image/jpeg" });
      res.end(fakeJpeg);
      return;
    }
    if (path.startsWith("/components/thumbnails/handheld/mirrored/")) {
      res.writeHead(200, { "content-type": "image/webp" });
      res.end(fakeWebp);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = httpServer.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createAppLaunchFlowServer({ baseUrl, token: "test-token" });
  const client = new Client({ name: "catalog-test", version: "1.0.0" });

  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const sheetResult: any = await client.callTool({
      name: "editor_catalog",
      arguments: { mode: "preview", sheet: "handheld-iphone-normal" },
    });
    assert.equal(sheetResult.isError, undefined);
    assert.equal(sheetResult.content[0].type, "image");
    assert.equal(sheetResult.content[0].mimeType, "image/jpeg");
    assert.equal(sheetResult.content[0].data, fakeJpeg.toString("base64"));
    assert.match(sheetResult.content[1].text, /iPhone Handheld Poses/);

    const singleResult: any = await client.callTool({
      name: "editor_catalog",
      arguments: { mode: "preview", handheldVariant: "handheld-ymsc3k-mirrored" },
    });
    assert.equal(singleResult.isError, undefined);
    assert.equal(singleResult.content[0].type, "image");
    assert.equal(singleResult.content[0].mimeType, "image/webp");
    assert.equal(singleResult.content[0].data, fakeWebp.toString("base64"));
    assert.match(singleResult.content[1].text, /Pose 12.*mirrored/);

    const invalidBoth: any = await client.callTool({
      name: "editor_catalog",
      arguments: {
        mode: "preview",
        sheet: "handheld-iphone-normal",
        handheldVariant: "handheld-ymsc3k",
      },
    });
    assert.equal(invalidBoth.isError, true);

    const invalidVariant: any = await client.callTool({
      name: "editor_catalog",
      arguments: { mode: "preview", handheldVariant: "handheld-../../etc/passwd" },
    });
    assert.equal(invalidVariant.isError, true);

    assert.equal(seenPaths.length, 2);
  } finally {
    await client.close();
    await server.close();
    httpServer.close();
  }
});

test("device discovery and both editors direct authors to modern frames", () => {
  const guidance = [
    SERVER_INSTRUCTIONS,
    ...(["screenshots", "socialGraphics"] as const).map((feature) =>
      getEditorReference(feature, "ScreenshotNode").instructions.join(" "),
    ),
    ...(["overview", "3d_devices", "handheld_devices"] as const).map(
      (section) => JSON.stringify(queryEditorCatalog({ section })),
    ),
  ];
  for (const text of guidance) {
    assert.match(text, /model3D.*straight-on.*rotationX.*rotationY.*rotationZ.*0/);
    assert.match(text, /calibrated handheld-<id>/);
    assert.doesNotMatch(text, /returns to the 2D frame|or 2D frames/);
  }
});

test("every catalog entry is reachable through nextOffset and mirrored pose IDs are searchable", () => {
  for (const section of ["handheld_devices", "design_elements", "curated_elements"] as const) {
    let offset: number | null = 0;
    const ids = new Set<string>();
    while (offset !== null) {
      const page = queryEditorCatalog({ section, limit: 17, offset }) as any;
      assert.equal(page.offset, offset);
      for (const item of page.items) ids.add(item.id);
      if (page.nextOffset === null) assert.equal(ids.size, page.totalMatched);
      else assert.equal(page.nextOffset, offset + 17);
      offset = page.nextOffset;
    }
  }
  const pose = queryEditorCatalog({ section: "handheld_devices", search: "handheld-ymsc3k-mirrored" }) as any;
  assert.equal(pose.totalMatched, 1);
  assert.equal(pose.items[0].mirroredVariant3D, "handheld-ymsc3k-mirrored");
});
