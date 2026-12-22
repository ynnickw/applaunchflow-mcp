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

test("draft previews and review aliases return only server JPEGs without a client layout", async (t) => {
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
        clientPreview: true, serverPreview:true,
      });
      return Response.json({
        projectId,
        status:"ready",previewId:"a".repeat(64),image:"/9j/2Q==",screens:[1],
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
        name: "preview_screenshot_set",
        arguments: { projectId, layout, screens },
      });
    assert.equal((await preview([2])).isError, true);
    assert.equal((await preview([1, 1])).isError, true);
    const result = await preview([1]);
    assert.ok(!result.isError, JSON.stringify(result.content));
    assert.equal(calls, 1);
    assert.equal(result._meta?.layoutResult, undefined);
    assert.equal((result.content as any[])[0].type, "image");
    assert.doesNotMatch(JSON.stringify(result), /dawn.jpg|readReceipt/);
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
        status:"ready",previewId:"a".repeat(64),image:"/9j/2Q==",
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
    const tool = tools.find((t) => t.name === "preview_screenshot_set")!;
    assert.equal(tool.annotations?.readOnlyHint, true);
    assert.match(
      (tool._meta?.ui as { resourceUri: string }).resourceUri,
      /preview-gallery-v3/,
    );
    assert.ok(
      !tools.some((t) =>
        ["preview_layout_local", "preview_screenshots", "preview_layout"].includes(t.name),
      ),
    );
    const preview = (args: Record<string, unknown>) =>
      client.callTool({
        name: "preview_screenshot_set",
        arguments: { projectId, ...args },
      });
    for (const args of [
      { layout, variantId },
      { maxEdge: 1600 },
      { screens: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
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
      assert.equal((result.content as any[])[0].type,"image");
      assert.deepEqual((result.structuredContent as any).data.screens,[0,1]);
      assert.equal(result._meta?.layoutResult,undefined);
    }
    legacy = true;
    assert.equal((await preview({ variantId })).isError, true);
    assert.equal(calls.length, 3);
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
