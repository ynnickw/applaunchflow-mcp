import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";
const projectId = "00000000-0000-4000-8000-000000000001";
const layout = {
  template: "draft",
  platform: "ios",
  canvasWidth: 1320,
  canvasHeight: 2868,
  backgroundColor: "#ffeecc",
  screens: [0, 1].map((index) => ({
    id: "s" + index,
    index,
    screenType: 1,
    screenshots: [],
    texts: [],
  })),
  panoramaBackground: { storagePath: "backgrounds/dawn.jpg", imageUrl: "" },
};

test("preview_layout renders the submitted draft inline without a saved variant, receipt or export", async (t) => {
  const calls: string[] = [];
  const bytes = Buffer.from([255, 216, 255, 217]);
  let saved = false;
  let draftRequest = true;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input));
      calls.push(url.pathname);
      if (url.host === "storage.test") return new Response(bytes);
      assert.equal(url.pathname, "/api/v1/screenshots/preview");
      assert.equal(init?.method, "POST");
      const body = JSON.parse(String(init?.body));
      if (draftRequest)
        assert.equal(
          new Headers(init?.headers).get("X-AppLaunchFlow-Frame-Policy"),
          "modern",
        );
      assert.deepEqual(body, {
        projectId,
        ...(draftRequest ? { layout } : { variantId: projectId }),
        screens: [1],
        maxEdge: 800,
        format: "jpeg",
      });
      return Response.json({
        projectId,
        draft: !saved,
        effectiveMaxEdge: 800,
        watermarked: true,
        variantId: saved ? projectId : null,
        platform: "ios",
        device: "phone",
        size: "canvas",
        language: "en",
        renderedWidth: 1320,
        renderedHeight: 2868,
        screenCount: 2,
        renderMs: 12,
        images: [
          {
            screenIndex: 1,
            width: 368,
            height: 800,
            url: "https://storage.test/preview.jpg?private=secret",
            mimeType: "image/jpeg",
          },
        ],
      });
    },
  );
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://dashboard.test", token: "synthetic" },
    { hosted: true },
  );
  const client = new Client({ name: "draft-review", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(a), server.connect(b)]);
  try {
    const tool = (await client.listTools()).tools.find(
      (tool) => tool.name === "preview_layout",
    );
    assert.equal(tool?.annotations?.readOnlyHint, true);
    const preview = (args: Record<string, unknown>) =>
      client.callTool({
        name: "preview_layout",
        arguments: { projectId, ...args },
      });
    for (const invalid of [
      {},
      { layout, variantId: projectId },
      { layout, screens: [2] },
      { layout: { ...layout, screens: [] } },
      { layout: { ...layout, screens: Array(11).fill(layout.screens[0]) } },
    ]) {
      assert.equal((await preview(invalid)).isError, true);
    }
    assert.equal(calls.length, 0);
    const input = { layout, screens: [1], maxEdge: 800 };
    const result = await preview(input);
    assert.ok(!result.isError, JSON.stringify(result.content));
    assert.deepEqual(calls, ["/api/v1/screenshots/preview", "/preview.jpg"]);
    assert.match(JSON.stringify(result.content), /Unsaved draft/);
    assert.match(JSON.stringify(result.content), /368x800/);
    assert.doesNotMatch(
      JSON.stringify(result),
      /secret|storage.test|readReceipt|dawn.jpg/,
    );
    assert.deepEqual(result.content.at(-1), {
      type: "image",
      data: bytes.toString("base64"),
      mimeType: "image/jpeg",
    });
    saved = true;
    assert.equal((await preview(input)).isError, true);
    assert.equal(calls.length, 3);
    draftRequest = false;
    const savedResult = await client.callTool({
      name: "preview_screenshots",
      arguments: {
        projectId,
        variantId: projectId,
        screens: [1],
        maxEdge: 800,
      },
    });
    assert.ok(!savedResult.isError);
    for (const response of [result, savedResult]) {
      const text = (response.content[0] as { text: string }).text;
      const summary = JSON.parse(text.split("\n").at(-1)!);
      assert.deepEqual(summary.imageSizes, ["368x800"]);
      assert.equal(summary.canvasSize, "1320x2868");
      assert.equal(summary.effectiveMaxEdge, 800);
      assert.equal(summary.watermarked, true);
    }
  } finally {
    await client.close();
    await server.close();
  }
});

test("client draft previews return only compressed private widget data and no server images", async (t) => {
  let calls = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: unknown, init?: RequestInit) => {
      calls++;
      assert.equal(
        new URL(String(input)).pathname,
        "/api/v1/screenshots/preview",
      );
      assert.equal(
        new Headers(init?.headers).get("X-AppLaunchFlow-Frame-Policy"),
        "modern",
      );
      assert.deepEqual(JSON.parse(String(init?.body)), {
        projectId,
        layout,
        screens: [1],
        clientPreview: true,
      });
      return Response.json({
        projectId,
        draft: true,
        variantId: null,
        platform: "ios",
        device: "phone",
        language: "en",
        screens: [1],
        clientLayout: layout,
        images: [],
      });
    },
  );
  const server = createAppLaunchFlowServer({
    baseUrl: "https://dashboard.test",
    token: "synthetic",
  });
  const client = new Client({ name: "local-draft", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(a), server.connect(b)]);
  try {
    const preview = (screens: number[]) =>
      client.callTool({
        name: "preview_layout_local",
        arguments: { projectId, layout, screens },
      });
    assert.equal((await preview([2])).isError, true);
    assert.equal((await preview([1, 1])).isError, true);
    const result = await preview([1]);
    assert.ok(!result.isError, JSON.stringify(result.content));
    assert.equal(calls, 1);
    const payload = JSON.parse(
      gunzipSync(
        Buffer.from(
          (result._meta?.layoutResult as any).payloadGzipBase64,
          "base64",
        ),
      ).toString(),
    );
    assert.equal(payload.mode, "draft");
    assert.deepEqual(payload.previewScreens, [1]);
    assert.deepEqual(payload.layouts.mobile, layout);
    assert.doesNotMatch(
      JSON.stringify([result.content, result.structuredContent]),
      /dawn.jpg|readReceipt/,
    );
  } finally {
    await client.close();
    await server.close();
  }
});

test("the hosted preview call reports the daily reset and points to local inspection", async (t) => {
  let requests = 0;
  t.mock.method(globalThis, "fetch", async () => {
    requests++;
    return Response.json(
      {
        code: "preview_daily_limit",
        detail: "Daily server preview limit reached.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": "23456",
          "Content-Type": "application/problem+json",
        },
      },
    );
  });
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://dashboard.test", token: "synthetic" },
    { hosted: true },
  );
  const client = new Client({ name: "daily-preview", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(a), server.connect(b)]);
  try {
    const result = await client.callTool({
      name: "preview_screenshots",
      arguments: { projectId },
    });
    assert.equal(result.isError, true);
    assert.equal(requests, 1);
    const recovery = (result.structuredContent as any).error.recovery;
    assert.equal(recovery.retryAfterSeconds, 23456);
    assert.match(recovery.retryAt, /Z$/);
    assert.equal(result.content[0].type, "text");
    assert.match(result.content[0].text, /preview_layout_local/);
    assert.doesNotMatch(result.content[0].text, /a minute/);
  } finally {
    await client.close();
    await server.close();
  }
});
