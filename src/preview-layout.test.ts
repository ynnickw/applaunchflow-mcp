import assert from "node:assert/strict";
import test from "node:test";
import { connectTestClient } from "./test-client.js";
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
  const { client, close } = await connectTestClient({
    baseUrl: "https://dashboard.test",
    token: "synthetic",
  });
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
    const reviewed=await client.callTool({name:"preview_layout",arguments:{projectId,layout,screens:[1],review:true}});
    for(const r of [result,reviewed]){
      assert.equal(r._meta?.layoutResult,undefined);
      assert.equal((r.content as any[])[0].type,"image");
      assert.doesNotMatch(JSON.stringify(r), /dawn.jpg|readReceipt/);
    }
  } finally {
    await close();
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
  const { client, close } = await connectTestClient(
    { baseUrl: "https://dashboard.test", token: "synthetic" },
    { hosted: true },
  );
  try {
    const tools = (await client.listTools()).tools;
    const tool = tools.find((t) => t.name === "preview_layout")!;
    assert.equal(tool.annotations?.readOnlyHint, true);
    assert.match(
      (tool._meta?.ui as { resourceUri: string }).resourceUri,
      /preview-gallery-v5/,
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
      assert.equal((result.content as any[])[0].type,"image");
      assert.deepEqual((result.structuredContent as any).data.screens,[0,1]);
      assert.equal(result._meta?.layoutResult,undefined);
    }
    legacy = true;
    assert.equal((await preview({ variantId })).isError, true);
    assert.equal(calls.length, 3);
  } finally {
    await close();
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
  const { client, close } = await connectTestClient({
    baseUrl: "https://dashboard.test",
    token: "synthetic",
  });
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
      "https://dashboard.test/mcp-assets/screenshot-preview.html#preview=" + token,
    );
    assert.ok(JSON.stringify(result.content).includes(token));
    assert.doesNotMatch(
      JSON.stringify(result),
      /dawn.jpg|snapshotId|synthetic|payloadGzipBase64/,
    );
    assert.equal((await call()).isError, true);
  } finally {
    await close();
  }
});

test("visual review returns a server image and text checks skip rendering", async(t)=>{
  let blocked=false;
  const flags:unknown[]=[];
  t.mock.method(globalThis,"fetch",async(url:unknown,init?:RequestInit)=>{
    const path=new URL(String(url)).pathname;
      if (path !== "/api/v1/screenshots/preview")
        return Response.json({ profile: null });
      const flag=JSON.parse(String(init?.body)).renderForReview;
      flags.push(flag);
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
        render: flag&&!blocked?{status:"ready",previewId:"a".repeat(64),image:"/9j/2Q==",screens:[0,1]}:undefined,
        assetIssues: blocked ? ["missing image"] : [],
      });
    },
  );
  const { client, close } = await connectTestClient(
    { baseUrl: "https://dashboard.test", token: "synthetic" },
    { hosted: true },
  );
  try {
    const run = (visual = true) =>
      client.callTool({
        name: "review_screenshot_design",
        arguments: { projectId, layout, visual },
      });
    const result = await run();
    const data = (result.structuredContent as any).data;
    assert.equal(data.visual.status, "ready");
    assert.equal(data.visual.inspectionRequired, true);
    assert.doesNotMatch(JSON.stringify(result.content), /dawn.jpg/);
    assert.equal(result._meta?.layoutResult,undefined);
    assert.ok((result.content as any[]).some(c=>c.type==="image"));
    const off = await run(false);
    assert.equal((off.structuredContent as any).data.visual.status, "disabled");
    assert.equal(off._meta?.layoutResult, undefined);
    assert.deepEqual(flags,[true,undefined]);
    blocked = true;
    const missing = await run();
    assert.equal(
      (missing.structuredContent as any).data.visual.status,
      "blocked",
    );
    assert.equal(missing._meta?.layoutResult, undefined);
  } finally {
    await close();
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
  const { client, close } = await connectTestClient({
    baseUrl: "https://dashboard.test",
    token: "fixture",
  });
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
    await close();
  }
});

test("slow previews return a resumable ID and reject invalid results", async (t) => {
  const previewId = "c".repeat(64);
  let clock = Date.now();
  t.mock.method(Date, "now", () => clock);
  const replies = [
    { previewId, status: "pending" },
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
  const { client, close } = await connectTestClient({
    baseUrl: "https://dashboard.test",
    token: "fixture",
  });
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
    assert.match(JSON.stringify(result.content), /get_screenshot_preview/);
    const stillPending = await client.callTool({
      name: "get_screenshot_preview",
      arguments: { projectId, previewId },
    });
    assert.match(JSON.stringify(stillPending.content), /Stop automatic tool retries/);
    for (let i = 0; i < 4; i++) {
      const error = await client.callTool({
        name: "get_screenshot_preview",
        arguments: { projectId, previewId },
      });
      assert.equal(error.isError, true);
      assert.equal((error._meta?.previewGallery as any).rows[0].state, "failed");
      assert.ok(error.content.every((block) => block.type !== "image"));
    }
    assert.equal(replies.length, 0);
  } finally {
    await close();
  }
});

test("preview retrieval cannot start a render or open another gallery", async t => {
  const previewId = "d".repeat(64);
  const name = "get_screenshot_preview";
  const calls: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    calls.push(JSON.parse(String(init.body)));
    return Response.json({ previewId, status: "ready", screens: [1], image: "/9j/2Q==" });
  });
  const { client, close } = await connectTestClient({
    baseUrl: "https://dashboard.test", token: "fixture",
  }, { hosted: true });
  try {
    const tool = (await client.listTools()).tools.find(t => t.name === name)!;
    assert.equal(tool._meta?.["openai/outputTemplate"], undefined);
    assert.equal(tool._meta?.ui, undefined);
    assert.equal(tool._meta?.["openai/widgetAccessible"], true);
    assert.equal(tool.annotations?.readOnlyHint, true);
    for (const args of [{ projectId }, { projectId, previewId, layout }]) {
      assert.equal((await client.callTool({ name, arguments: args })).isError, true);
    }
    const result = await client.callTool({ name, arguments: { projectId, previewId } });
    assert.equal(result.content[0].type, "image");
    assert.deepEqual(calls, [{ projectId, previewId, clientPreview: true, serverPreview: true }]);
  } finally {
    await close();
  }
});
