import assert from "node:assert/strict";
import { promises as dns } from "node:dns";
import test from "node:test";
import sharp from "sharp";
import { connectTestClient } from "./test-client.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const baseUrl = "https://dashboard.example";
const paths = ["red", "blue", "lime", "yellow", "magenta", "cyan", "black"];
const prepare = {
  name: "prepare_screenshot_styles",
  arguments: { generationId: projectId, selectedScreenshotPaths: paths },
};

test("preparation fills a cached catalog's missing pack using only selected captures in story order, then reuses it", async (t) => {
  const writes: string[] = [];
  const downloads: string[] = [];
  const library = ["unused", ...paths].reverse();
  const catalogKey = "a".repeat(64);
  let saved = false;
  let sheet = "";
  t.mock.method(dns, "lookup", async () => [{ address: "1.1.1.1" }]);
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    const headers = new Headers(init.headers);
    if (url.hostname === "assets.example") {
      assert.equal(headers.has("authorization"), false);
      const background = url.pathname.slice(1);
      downloads.push(background);
      const bytes = await sharp({
        create: { width: 30, height: 60, channels: 3, background },
      })
        .png()
        .toBuffer();
      return new Response(new Uint8Array(bytes), {
        headers: { "content-type": "image/png" },
      });
    }
    assert.equal(headers.get("authorization"), "Bearer test-token");
    if (init.method === "POST") writes.push(url.pathname);
    const reply = (data: unknown) => Response.json({ data, meta: {} });
    switch (url.pathname) {
      case "/api/v1/screenshots/generate":
        return reply({
          catalogKey,
          cacheHit: true,
          templatePayloads: { clean: {} },
        });
      case "/api/v1/projects/" + projectId + "/screenshot-illustrations":
        return reply({
          enabled: true,
          pack: saved ? { urls: ["a", "b", "c", "d"] } : null,
        });
      case "/api/v1/projects/" + projectId:
        return reply({
          project: {
            metadata: { appName: "Pocket Grove", secret: "never send" },
          },
        });
      case "/api/v1/projects/" + projectId + "/screenshots":
        return reply({
          paths: library,
          screenshotUrls: library.map(
            (path) => "https://assets.example/" + path + "?private=1",
          ),
        });
      case "/api/v1/illustrations/generate": {
        const body = JSON.parse(String(init.body));
        assert.equal(body.projectId, projectId);
        assert.equal(body.count, 4);
        assert.equal(body.purpose, "screenshot-pack");
        assert.ok(headers.has("idempotency-key"));
        assert.match(body.prompt, /Pocket Grove/);
        assert.doesNotMatch(body.prompt, /never send/);
        assert.match(body.layoutImageBase64, /^data:image\/jpeg;base64,/);
        assert.ok(body.layoutImageBase64.length <= 3_000_000);
        sheet = body.layoutImageBase64.split(",")[1];
        saved = true;
        return reply({ projectPack: true });
      }
      default:
        return new Response(null, { status: 404 });
    }
  });
  const { client, close } = await connectTestClient(
    { baseUrl, token: "test-token" },
    { hosted: true },
  );
  try {
    for (const status of ["generated", "reused"]) {
      const result = await client.callTool(prepare);
      assert.ok(!result.isError);
      const data = (result.structuredContent as any).data;
      assert.equal(data.artwork, status);
      assert.equal(data.cacheHit, true);
      assert.equal(data.catalogKey, catalogKey);
      assert.doesNotMatch(JSON.stringify(result), /private=1|base64/);
    }
    assert.deepEqual(downloads, paths);
    assert.deepEqual(writes, [
      "/api/v1/screenshots/generate",
      "/api/v1/illustrations/generate",
      "/api/v1/screenshots/generate",
    ]);
    const { data, info } = await sharp(Buffer.from(sheet, "base64"))
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [2400, 2400]);
    const colors = paths.map((_, i) => {
      const start =
        ((Math.floor(i / 3) * 800 + 400) * 2400 + (i % 3) * 800 + 400) * 3;
      return Array.from(data.subarray(start, start + 3), (v) =>
        Number(v > 127),
      );
    });
    assert.deepEqual(colors, [
      [1, 0, 0],
      [0, 0, 1],
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 1],
      [0, 1, 1],
      [0, 0, 0],
    ]);
  } finally {
    await close();
  }
});

test("invalid catalogs, unreadable packs and missing captures never start an artwork request", async (t) => {
  const writes: string[] = [];
  let failure = "catalog";
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    if (init.method === "POST") writes.push(url.pathname);
    if (url.pathname === "/api/v1/screenshots/generate")
      return Response.json(
        failure === "catalog"
          ? {}
          : { catalogKey: "a".repeat(64), templatePayloads: { clean: {} } },
      );
    if (url.pathname.endsWith("/screenshot-illustrations"))
      return Response.json(
        { enabled: true, pack: null },
        { status: failure === "access" ? 403 : 200 },
      );
    if (url.pathname.endsWith("/screenshots"))
      return Response.json({
        paths: ["unused"],
        screenshotUrls: ["https://example.org/unused.png"],
      });
    return Response.json({ project: {} });
  });
  const { client, close } = await connectTestClient({
    baseUrl,
    token: "test-token",
  });
  try {
    assert.equal((await client.callTool(prepare)).isError, true);
    for (failure of ["access", "missing"]) {
      const result = await client.callTool(prepare);
      assert.equal((result.structuredContent as any).data.artwork, "stock");
    }
    assert.deepEqual(writes, Array(3).fill("/api/v1/screenshots/generate"));
  } finally {
    await close();
  }
});

test("quota, provider error and concurrent preparation preserve a usable gallery without retrying artwork", async (t) => {
  const image = await sharp({
    create: { width: 12, height: 24, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  let status = 403;
  let writes = 0;
  let pending = false;
  t.mock.method(dns, "lookup", async () => [{ address: "1.1.1.1" }]);
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    if (url.hostname === "assets.example")
      return new Response(new Uint8Array(image), {
        headers: { "content-type": "image/png" },
      });
    if (url.pathname === "/api/v1/screenshots/generate")
      return Response.json({
        catalogKey: "a".repeat(64),
        templatePayloads: { clean: {} },
      });
    if (url.pathname.endsWith("/screenshot-illustrations"))
      return Response.json({
        enabled: true,
        pack: pending ? { urls: ["a", "b", "c", "d"] } : null,
      });
    if (url.pathname.endsWith("/screenshots"))
      return Response.json({
        paths,
        screenshotUrls: paths.map((path) => "https://assets.example/" + path),
      });
    if (url.pathname === "/api/v1/illustrations/generate") {
      writes++;
      pending = status === 202;
      return Response.json(pending ? { pending } : { error: "unavailable" }, {
        status,
      });
    }
    return Response.json({ project: {} });
  });
  const { client, close } = await connectTestClient({
    baseUrl,
    token: "test-token",
  });
  try {
    for (status of [403, 503, 202]) {
      const result = await client.callTool({
        ...prepare,
        arguments: {
          ...prepare.arguments,
          selectedScreenshotPaths: paths.slice(0, 3),
        },
      });
      assert.ok(!result.isError);
      const data = (result.structuredContent as any).data;
      assert.equal(data.artwork, status === 202 ? "reused" : "stock");
      assert.equal(data.displayTool, "browse_templates");
      assert.ok(data.galleryUrl);
    }
    assert.equal(writes, 3);
  } finally {
    await close();
  }
});
