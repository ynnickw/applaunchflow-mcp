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
        size: "canvas",
        formatId: null,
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
        name: "preview_layout",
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
    assert.equal(payload.previewReview, undefined);
    const reviewed = await client.callTool({
      name: "preview_layout",
      arguments: { projectId, layout, screens: [1], review: true },
    });
    assert.equal(calls, 2);
    const ref = (reviewed.structuredContent as any).data.review;
    assert.equal(ref.projectId, projectId);
    assert.equal(ref.waitForPreview, true);
    assert.ok(JSON.stringify(reviewed.content).includes(ref.snapshotId));
    const widget = JSON.parse(
      gunzipSync(
        Buffer.from(
          (reviewed._meta?.layoutResult as any).payloadGzipBase64,
          "base64",
        ),
      ).toString(),
    );
    assert.equal(widget.previewReview.snapshotId, ref.snapshotId);
    assert.ok(widget.previewReview.expiresAt > Date.now());
    assert.match(JSON.stringify(reviewed.content), /view_review_snapshot/);
    assert.doesNotMatch(
      JSON.stringify(reviewed.structuredContent),
      /dawn.jpg|readReceipt/,
    );
    assert.doesNotMatch(
      JSON.stringify([result.content, result.structuredContent]),
      /dawn.jpg|readReceipt/,
    );
  } finally {
    await client.close();
    await server.close();
  }
});

test("one widget tool handles saved variants and rejects obsolete render options or mixed targets", async (t) => {
  const variantId = "00000000-0000-4000-8000-000000000002";
  const calls: unknown[] = [];
  let legacy = false;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: unknown, init?: RequestInit) => {
      calls.push(String(input));
      assert.equal(
        new URL(String(input)).pathname,
        "/api/v1/screenshots/preview",
      );
      const body = JSON.parse(String(init?.body));
      assert.equal(body.clientPreview, true);
      assert.equal(body.layout, undefined);
      if (legacy)
        return Response.json({
          images: [{ url: "https://storage.test/should-never-download" }],
        });
      return Response.json({
        projectId,
        draft: false,
        variantId,
        device: "phone",
        platform: "android",
        language: "en",
        formatId: "android-play-high",
        size: "play-high",
        screens: [0, 1],
        clientLayout: { ...layout, signedUrl: "https://storage.test/secret" },
      });
    },
  );
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://dashboard.test", token: "synthetic" },
    { hosted: true },
  );
  const client = new Client({ name: "widget", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(a), server.connect(b)]);
  try {
    const tools = (await client.listTools()).tools;
    const tool = tools.find((t) => t.name === "preview_layout")!;
    assert.equal(tool.annotations?.readOnlyHint, true);
    assert.match(
      (tool._meta?.ui as { resourceUri: string }).resourceUri,
      /layout-result-v11/,
    );
    assert.ok(
      !tools.some((t) =>
        ["preview_layout_local", "preview_screenshots"].includes(t.name),
      ),
    );
    const preview = (args: Record<string, unknown>) =>
      client.callTool({
        name: "preview_layout",
        arguments: { projectId, ...args },
      });
    for (const args of [
      { layout, variantId },
      { maxEdge: 1600 },
      { screens: [0, 1, 2, 3, 4, 5, 6] },
      { layout, format: "png" },
    ]) {
      assert.equal((await preview(args)).isError, true);
    }
    assert.equal(calls.length, 0);
    for (const args of [
      { variantId, platform: "android", displaySize: "play-high" },
      {},
    ]) {
      const result = await preview(args);
      assert.ok(!result.isError, JSON.stringify(result.content));
      assert.ok(result.content.every((c) => c.type === "text"));
      assert.doesNotMatch(
        JSON.stringify([result.content, result.structuredContent]),
        /storage.test|readReceipt|dawn.jpg/,
      );
      const data = (result.structuredContent as any).data;
      assert.equal(
        new URL(data.editorUrl).searchParams.get("variantId"),
        variantId,
      );
      assert.equal(
        new URL(data.editorUrl).searchParams.get("format"),
        "android-play-high",
      );
      assert.deepEqual(data.previewTarget.previewScreens, [0, 1]);
      const payload = JSON.parse(
        gunzipSync(
          Buffer.from(
            (result._meta?.layoutResult as any).payloadGzipBase64,
            "base64",
          ),
        ).toString(),
      );
      assert.equal(payload.mode, "current");
      assert.equal(payload.layouts["android-play-high"].screens.length, 2);
    }
    legacy = true;
    assert.equal((await preview({ variantId })).isError, true);
    assert.equal(calls.length, 3);
  } finally {
    await client.close();
    await server.close();
  }
});

test("widgetless preview uses only a one-use link on the configured dashboard", async (t) => {
  const token = "A".repeat(43);
  let calls = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: unknown, init?: RequestInit) => {
      assert.equal(JSON.parse(String(init?.body)).browserPreview, true);
      return Response.json({
        projectId,
        draft: true,
        variantId: null,
        clientLayout: layout,
        device: "phone",
        screens: [0],
        browserPreview:
          ++calls === 1
            ? { token, expiresAt: new Date(Date.now() + 300000).toISOString() }
            : undefined,
      });
    },
  );
  const server = createAppLaunchFlowServer({
    baseUrl: "https://dashboard.test",
    token: "synthetic",
  });
  const client = new Client({ name: "local-browser", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(a), server.connect(b)]);
  try {
    const call = (review = false) =>
      client.callTool({
        name: "preview_layout",
        arguments: { projectId, layout, browserPreview: true, review },
      });
    assert.equal((await call(true)).isError, true);
    assert.equal(calls, 0);
    const result = await call();
    assert.equal(
      (result.structuredContent as any).data.previewUrl,
      "https://dashboard.test/mcp-assets/layout-result.html#preview=" + token,
    );
    assert.ok(JSON.stringify(result.content).includes(token));
    assert.doesNotMatch(
      JSON.stringify(result),
      /dawn.jpg|snapshotId|synthetic|payloadGzipBase64/,
    );
    assert.equal((await call()).isError, true);
  } finally {
    await client.close();
    await server.close();
  }
});

test("visual design review hands a private widget snapshot to the client and never marks unseen pixels reviewed", async (t) => {
  const worker = process.env.ALF_PREVIEW_WORKER;
  delete process.env.ALF_PREVIEW_WORKER;
  t.after(() => {
    if (worker !== undefined) process.env.ALF_PREVIEW_WORKER = worker;
  });
  let blocked = false;
  let snapshotId = "";
  t.mock.method(
    globalThis,
    "fetch",
    async (url: unknown, init?: RequestInit) => {
      const path = new URL(String(url)).pathname;
      if (path === "/api/v1/review-snapshots") {
        const body = JSON.parse(String(init?.body));
        assert.equal(body.snapshotId, snapshotId);
        assert.equal(body.projectId, projectId);
        assert.equal(body.waitForPreview, true);
        return Response.json({ mimeType: "image/png", png: "iVBORw0KGgo=" });
      }
      if (path !== "/api/v1/screenshots/preview")
        return Response.json({ profile: null });
      return Response.json({
        projectId,
        draft: true,
        variantId: null,
        device: "phone",
        platform: "ios",
        language: "default",
        size: "canvas",
        formatId: null,
        screens: [0, 1],
        clientLayout: layout,
        assetIssues: blocked ? ["missing image"] : [],
      });
    },
  );
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://dashboard.test", token: "synthetic" },
    { hosted: true },
  );
  const client = new Client({ name: "visual-review", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(a), server.connect(b)]);
  try {
    const run = (visual = true) =>
      client.callTool({
        name: "review_screenshot_design",
        arguments: { projectId, layout, visual },
      });
    const result = await run();
    const data = (result.structuredContent as any).data;
    assert.equal(data.visual.status, "widget-pending");
    assert.equal(data.visual.inspectionRequired, true);
    assert.doesNotMatch(JSON.stringify(result.content), /dawn.jpg/);
    snapshotId = data.review.snapshotId;
    const widget = JSON.parse(
      gunzipSync(
        Buffer.from(
          (result._meta?.layoutResult as any).payloadGzipBase64,
          "base64",
        ),
      ).toString(),
    );
    assert.equal(widget.previewReview.snapshotId, snapshotId);
    assert.deepEqual(widget.layouts.mobile, layout);
    const review = await client.callTool({
      name: "view_review_snapshot",
      arguments: data.review,
    });
    assert.equal((review.content as any[])[0].type, "image");
    const off = await run(false);
    assert.equal((off.structuredContent as any).data.visual.status, "disabled");
    assert.equal(off._meta?.layoutResult, undefined);
    blocked = true;
    const missing = await run();
    assert.equal(
      (missing.structuredContent as any).data.visual.status,
      "blocked",
    );
    assert.equal(missing._meta?.layoutResult, undefined);
  } finally {
    await client.close();
    await server.close();
  }
});

test("server inspection returns JPEG content and a gallery and resumes without creating a second job", async (t) => {
  const previewId = "a".repeat(64);
  const calls: unknown[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (url: unknown, init?: RequestInit) => {
      assert.equal(
        new URL(String(url)).pathname,
        "/api/v1/screenshots/preview",
      );
      const body = JSON.parse(String(init?.body));
      calls.push(body);
      return Response.json({
        previewId,
        status: "ready",
        screens: [0, 1],
        image: "/9j/2Q==",
      });
    },
  );
  const server = createAppLaunchFlowServer({
    baseUrl: "https://dashboard.test",
    token: "fixture",
  });
  const client = new Client({ name: "inspect", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(a), server.connect(b)]);
  const name = "preview_screenshot_set";
  try {
    const tool = (await client.listTools()).tools.find((x) => x.name === name)!;
    assert.equal(tool.outputSchema, undefined);
    assert.match(String(tool._meta?.["openai/outputTemplate"]), /preview-gallery/);
    assert.equal(tool.annotations?.readOnlyHint, true);
    for (const args of [
      { projectId, layout },
      { projectId, previewId },
    ]) {
      const result = await client.callTool({ name, arguments: args });
      assert.equal((result._meta?.previewGallery as any).rows[0].image, "/9j/2Q==");
      assert.ok(!JSON.stringify(result.structuredContent).includes("/9j/"));
      assert.deepEqual((result.content as any[])[0], {
        type: "image",
        mimeType: "image/jpeg",
        data: "/9j/2Q==",
      });
    }
    assert.equal(
      (
        await client.callTool({
          name,
          arguments: { projectId, previewId, layout },
        })
      ).isError,
      true,
    );
    assert.deepEqual(calls, [
      { projectId, layout, clientPreview: true, serverPreview: true },
      { projectId, previewId, clientPreview: true, serverPreview: true },
    ]);
  } finally {
    await client.close();
    await server.close();
  }
});

test("slow previews return a resumable ID and reject invalid results", async (t) => {
  const previewId = "c".repeat(64);
  let clock = Date.now();
  t.mock.method(Date, "now", () => clock);
  const replies = [
    { previewId, status: "pending" },
    { previewId, status: "expired" },
    { previewId, status: "failed" },
    { previewId, status: "ready", screens: [0], image: "invalid" },
    {
      previewId: "b".repeat(64),
      status: "ready",
      screens: [0],
      image: "/9j/2Q==",
    },
  ];
  t.mock.method(globalThis, "fetch", async () => {
    clock += 20000;
    return Response.json(replies.shift());
  });
  const server = createAppLaunchFlowServer({
    baseUrl: "https://dashboard.test",
    token: "fixture",
  });
  const client = new Client({ name: "inspect", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(a), server.connect(b)]);
  const name = "preview_screenshot_set";
  try {
    const result = await client.callTool({
      name,
      arguments: { projectId, layout },
    });
    assert.equal((result._meta?.previewGallery as any).rows[0].previewId, previewId);
    assert.deepEqual((result.structuredContent as {data: unknown}).data, {
      projectId,
      previewId,
      status: "pending",
    });
    for (let i = 0; i < 4; i++) {
      const error = await client.callTool({
        name,
        arguments: { projectId, previewId },
      });
      assert.equal(error.isError, true);
      assert.equal((error._meta?.previewGallery as any).rows[0].state, "failed");
      assert.ok(error.content.every((block) => block.type !== "image"));
    }
    assert.equal(replies.length, 0);
  } finally {
    await client.close();
    await server.close();
  }
});
