import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import sharp from "sharp";
import { connectTestClient } from "./test-client.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const variantId = "00000000-0000-4000-8000-000000000002";
const catalogKey = "c".repeat(64);

test("hosted capture, private PUT, dashboard order, selected preview and editable variant", async () => {
  const stored = new Map<string, Buffer>();
  const pending = new Map<string, string>();
  const writes: string[] = [];
  let baseUrl = "";
  const layout = {
    template: "journal",
    platform: "ios",
    canvasWidth: 1290,
    canvasHeight: 2796,
    backgroundColor: "#faf7ed",
    screens: [
      {
        id: "s0",
        texts: [{ id: "t0", fontFamily: "Playfair Display" }],
        screenshots: [{ id: "device", path: "mobile/ios/a.png" }],
      },
    ],
    themePaletteMode: "v2",
  };
  const api = createServer(async (req, res) => {
    const url = new URL(req.url!, baseUrl);
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    const send = (data: unknown, status = 200) => {
      res
        .writeHead(status, { "Content-Type": "application/json" })
        .end(JSON.stringify(data));
    };
    if (req.method === "PUT") {
      const path = pending.get(url.href);
      if (
        !path ||
        req.headers.authorization ||
        req.headers["content-type"] !== "image/png"
      )
        return send({}, 403);
      pending.delete(url.href);
      stored.set(path, bytes);
      return send({});
    }
    if (req.headers.authorization !== "Bearer test-token") return send({}, 401);
    const body = bytes.length ? JSON.parse(bytes.toString()) : {};
    if (req.method === "POST") writes.push(url.pathname);
    switch (url.pathname) {
      case "/api/v1/assets/upload/signed-url": {
        const path = "mobile/ios/" + body.filename;
        const fullPath = projectId + "/" + path;
        const uploadUrl =
          baseUrl +
          "/storage/v1/object/upload/sign/screenshots/" +
          fullPath +
          "?token=test-ticket";
        pending.set(uploadUrl, path);
        return send({ path, fullPath, uploadUrl, upsert: false });
      }
      case "/api/v1/projects/" + projectId + "/screenshots":
        return send({
          paths: [...stored.keys()].reverse(),
          deviceTypes: ["phone", "phone", "phone"],
          platforms: ["ios", "ios", "ios"],
          screenshotUrls: [],
        });
      case "/api/v1/projects/" + projectId:
        return send({ project: { platform: "ios" } });
      case "/api/v1/screenshots/generate":
        if (
          !body.previewAllTemplates ||
          body.creativeBrief !== "Show offline maps" ||
          body.generationId !== projectId ||
          JSON.stringify(body.selectedScreenshotPaths) !==
            JSON.stringify([...stored.keys()])
        )
          return send({}, 400);
        return send({
          catalogKey,
          templatePayloads: { clean: {}, journal: {}, studio: {} },
        });
      case "/api/v1/templates":
        return send({
          templates: [
            { id: "studio" },
            { id: "clean" },
            {
              id: "journal",
              categories: ["wellness"],
              typography: { fontFamily: "Playfair Display" },
            },
          ],
        });
      case "/api/v1/screenshots/template-catalog": {
        const query = url.searchParams;
        if (
          query.get("generationId") !== projectId ||
          query.get("catalogKey") !== catalogKey
        )
          return send({}, 403);
        return send({
          templateLayoutsByDevice: {
            phone: { journal: layout, studio: {}, clean: {} },
          },
        });
      }
      case "/api/v1/screenshots/preview":
        if (
          req.headers["x-applaunchflow-frame-policy"] !== "modern" ||
          body.projectId !== projectId ||
          body.layout ||
          body.variantId ||
          body.style?.catalogKey !== catalogKey ||
          body.style.templateId !== "journal" ||
          body.style.paletteMode !== "v2"
        )
          return send({}, 400);
        return send({
          projectId,
          status: "ready",
          previewId: "a".repeat(64),
          image: "/9j/2Q==",
          screens: [0],
        });
      case "/api/v1/screenshots/apply-template":
        if (
          body.templateId !== "journal" ||
          body.paletteMode !== "v2" ||
          body.catalogKey !== catalogKey ||
          body.replaceVariantId
        )
          return send({}, 400);
        return send({ variantId, detectedLanguage: "de" });
      default:
        return send({}, 404);
    }
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  baseUrl = "http://127.0.0.1:" + (api.address() as AddressInfo).port;
  const { client, close } = await connectTestClient(
    { baseUrl, token: "test-token" },
    { hosted: true },
  );
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, JSON.stringify(result.content));
    return (result.structuredContent as any).data;
  };
  try {
    const captures = await Promise.all(
      ["red", "green", "blue"].map((background) =>
        sharp({ create: { width: 12, height: 24, channels: 3, background } })
          .png()
          .toBuffer(),
      ),
    );
    const files = captures.map((capture, i) => ({
      filename: i + ".png",
      sizeBytes: capture.length,
    }));
    const grant = await call("upload_screenshots", {
      projectId,
      deviceType: "mobile",
      platform: "ios",
      directFiles: files,
    });
    assert.equal(grant.status, "awaiting_upload");
    assert.equal(stored.size, 0);
    const paths = [];
    for (const target of grant.destinations) {
      const data = captures[target.index];
      const put = () =>
        fetch(target.putUrl, {
          method: "PUT",
          headers: { "content-type": target.contentType },
          body: new Uint8Array(data),
          redirect: "error",
        });
      assert.equal((await put()).status, 200);
      assert.equal((await put()).status, 403);
      assert.deepEqual(stored.get(target.path), data);
      paths.push(target.path);
    }
    const listed = await call("list_source_screenshots", { projectId });
    assert.equal(listed.screenshots.length, 3);
    for (const path of paths)
      assert.ok(
        listed.screenshots.some((s: { path: string }) => s.path === path),
      );
    const prepared = await call("prepare_screenshot_styles", {
      creativeBrief: " Show offline maps ",
      generationId: projectId,
      selectedScreenshotPaths: paths,
    });
    const gallery = await call(prepared.displayTool, {
      generationId: projectId,
      catalogKey: prepared.catalogKey,
    });
    assert.equal(
      new URL(gallery.galleryUrl).searchParams.get("action"),
      "apply",
    );
    const third = gallery.choices[2];
    assert.equal(third.position, 3);
    assert.equal(third.templateId, "journal");
    assert.equal(third.font, "Playfair Display");
    const style = {
      catalogKey,
      templateId: third.templateId,
      paletteMode: "v2",
    };
    const preview = await call("preview_screenshot_set", { projectId, style });
    assert.equal(preview.status, "ready");
    const linked = new URL(preview.galleryUrl);
    assert.equal(linked.origin, baseUrl);
    assert.equal(linked.pathname, "/template-gallery");
    assert.deepEqual(Object.fromEntries(linked.searchParams), {
      generationId: projectId,
      device: "phone",
      catalogKey,
      selected: third.templateId,
      palette: "v2",
      action: "apply",
    });
    for (const args of [
      { projectId, style: { ...style, catalogKey: "invalid" } },
      { projectId, style, variantId },
      { projectId, style, layout },
    ]) {
      const failed = await client.callTool({
        name: "preview_layout",
        arguments: args,
      });
      assert.equal(failed.isError, true);
    }
    assert.deepEqual(writes.slice(3), [
      "/api/v1/screenshots/generate",
      "/api/v1/screenshots/preview",
    ]);
    const selected = await call("apply_screenshot_style", {
      generationId: projectId,
      ...style,
    });
    assert.equal(selected.variantId, variantId);
    assert.equal(selected.language, "de");
    assert.equal(selected.paletteMode, "v2");
    assert.equal(
      new URL(selected.editorUrl).searchParams.get("variantId"),
      variantId,
    );
    assert.equal(
      writes.filter((path) => path.endsWith("apply-template")).length,
      1,
    );
  } finally {
    await close();
    await new Promise<void>((resolve) => api.close(() => resolve()));
  }
});
