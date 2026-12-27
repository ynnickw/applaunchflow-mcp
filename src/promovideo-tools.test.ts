import assert from "node:assert/strict";
import test from "node:test";
import { McpServer } from "@modelcontextprotocol/server";
import {
  AppLaunchFlowApiError,
  type AppLaunchFlowClient,
} from "./client/api.js";
import {
  parsePromoFormat,
  registerPromoVideoTools,
  resolvePromoExportOptions,
} from "./tools/promovideo.js";

type Handler = (args: Record<string, unknown>, ctx: unknown) => Promise<any>;

function setup(overrides: Record<string, unknown>) {
  const server = new McpServer({ name: "promo-test", version: "1" });
  const calls: Array<{ name: string; args: unknown[] }> = [];
  const record =
    (name: string, result: unknown = {}) =>
    async (...args: unknown[]) => {
      calls.push({ name, args });
      return typeof result === "function"
        ? (result as Function)(...args)
        : result;
    };
  const client = {
    credentials: { token: "t", baseUrl: "http://localhost:3011" },
    getPromoVideo: record("getPromoVideo", {
      project: {
        id: "p",
        remotion_code: { previewFormat: "social:9:16", scenes: [] },
      },
      language: "en",
      sourceLanguage: "en",
      availableLanguages: ["en", "de"],
    }),
    updatePromoVideo: record("updatePromoVideo", {
      durationInFrames: 300,
      filledDefaults: ["version"],
      derived: ["phoneId"],
    }),
    ...Object.fromEntries(
      Object.entries(overrides).map(([key, value]) => [
        key,
        record(key, value),
      ]),
    ),
  } as unknown as AppLaunchFlowClient;
  registerPromoVideoTools(server, client);
  const handlers = (
    server as unknown as {
      _registeredTools: Record<string, { handler: Handler }>;
    }
  )._registeredTools;
  const call = (name: string, args: Record<string, unknown>) =>
    handlers[name].handler(args, { mcpReq: {} });
  return { calls, call };
}

const projectId = "00000000-0000-4000-8000-000000000001";
const generationJobId = "00000000-0000-4000-8000-000000000002";

test("cold generation returns a pending picker without waiting for candidates", async () => {
  const { call, calls } = setup({ generatePromoVideo: { generationJobId } });
  const result = await call("generate_promo_video", {
    projectId,
    message: "fresh",
  });
  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.data.status, "preparing");
  assert.equal(result._meta.promoVideoPicker.generationJobId, generationJobId);
  assert.match(result.structuredContent.data.pickerUrl, /generationJobId=/);
  assert.equal(
    calls.length,
    1,
    "preparation must not load or apply candidates synchronously",
  );
  assert.deepEqual(calls[0].args[0], {
    projectId,
    message: "fresh",
    candidateCount: 3,
  });
  assert.match(String(calls[0].args[1]), /^[a-f0-9-]{36}$/);
});

test("polling preparation never generates again and keeps candidate configs private", async () => {
  let status = "running";
  const candidateKey = "a".repeat(64);
  const candidates = [1, 2, 3].map((id) => ({
    id: String(id),
    title: `Concept ${id}`,
    config: { privateMarker: "secret-config" },
  }));
  const { call, calls } = setup({
    getGenerationJob: () => ({
      job: {
        generation_id: projectId,
        operation: "/api/promovideo/generate",
        status,
        response_body: { candidateKey, candidates },
      },
    }),
    getProject: {},
    listProjectScreenshots: { paths: [], screenshotUrls: [] },
    requestJson: {
      generationId: projectId,
      candidateKey,
      screenshotPaths: [],
      candidates,
    },
  });
  const pending = await call("get_promo_video_generation", {
    projectId,
    generationJobId,
  });
  assert.equal(pending.structuredContent.data.status, "preparing");
  status = "completed";
  const ready = await call("get_promo_video_generation", {
    projectId,
    generationJobId,
  });
  assert.equal(ready.structuredContent.data.candidateKey, candidateKey);
  assert.equal(
    (await call("browse_promo_concepts", {projectId, candidateKey}))._meta.promoVideoPicker.batchJson.includes("secret-config"),
    true,
  );
  assert.equal(
    JSON.stringify([ready.content, ready.structuredContent]).includes(
      "secret-config",
    ),
    false,
  );
  assert.equal(
    calls.some((call) => call.name === "generatePromoVideo"),
    false,
  );
});

test("preparation polling rejects failed, foreign-project and unrelated jobs", async () => {
  for (const job of [
    {
      generation_id: generationJobId,
      operation: "/api/promovideo/generate",
      status: "completed",
    },
    {
      generation_id: projectId,
      operation: "/api/graphics/generate",
      status: "completed",
    },
    {
      generation_id: projectId,
      operation: "/api/promovideo/generate",
      status: "failed",
      error: "Preparation interrupted",
    },
  ]) {
    const { call, calls } = setup({ getGenerationJob: { job } });
    assert.equal(
      (await call("get_promo_video_generation", { projectId, generationJobId }))
        .isError,
      true,
    );
    assert.equal(calls.length, 1);
  }
});

test("export options follow the editor dialog rules and the video's format", () => {
  assert.deepEqual(parsePromoFormat("ipad:11"), {
    category: "ipad",
    size: "11",
  });
  assert.deepEqual(parsePromoFormat("social:9:16"), {
    category: "social",
    size: "9:16",
  });
  assert.deepEqual(parsePromoFormat("appStore:duo"), {
    category: "appStore",
    size: "duo",
  });
  assert.deepEqual(parsePromoFormat("social:4:3"), {
    category: "social",
    size: "4:3",
  });
  assert.deepEqual(parsePromoFormat("bogus"), {
    category: "appStore",
    size: "default",
  });
  assert.deepEqual(resolvePromoExportOptions({}, "social:1:1"), {
    category: "social",
    size: "1:1",
    format: "mp4",
    quality: "1080p",
  });
  assert.equal(
    resolvePromoExportOptions({ category: "ipad" }, "social:1:1").size,
    "12.9",
  );
  assert.throws(
    () => resolvePromoExportOptions({ category: "ipad", size: "6.9" }, null),
    /not valid for category "ipad"/,
  );
  assert.throws(
    () =>
      resolvePromoExportOptions(
        { category: "creative", size: "header", quality: "720p" },
        null,
      ),
    /MP4 at 1080p/,
  );
});

test("get returns the config as `config` and receipts are scoped per language", async () => {
  const { call, calls } = setup({});
  const read = await call("get_promo_video", {
    generationId: projectId,
    language: "de",
  });
  assert.equal(read.structuredContent.data.config.previewFormat, "social:9:16");
  assert.equal(read.structuredContent.data.project.remotion_code, undefined);
  assert.deepEqual(read.structuredContent.data.availableLanguages, [
    "en",
    "de",
  ]);
  assert.deepEqual(calls[0].args, [projectId, undefined, "de"]);

  const { readReceipt } = read.structuredContent.data;
  const blocked = await call("update_promo_video", {
    projectId,
    config: { scenes: [] },
    readReceipt,
  });
  assert.equal(blocked.isError, true);
  assert.match(blocked.content[0].text, /get_promo_video first/);

  const saved = await call("update_promo_video", {
    projectId,
    language: "de",
    config: { scenes: [] },
    readReceipt,
  });
  assert.equal(saved.isError, undefined);
  const body = calls.find((c) => c.name === "updatePromoVideo")!
    .args[0] as Record<string, unknown>;
  assert.equal(body.language, "de");
  assert.equal("expectedRevision" in body, false);
  assert.deepEqual(saved.structuredContent.data.filledDefaults, ["version"]);
  assert.match(saved.content[0].text, /Derived: phoneId/);
  assert.match(saved.content[0].text, /Editor URL: http/);
  const reused = await call("update_promo_video", {
    projectId,
    language: "de",
    config: { scenes: [] },
    readReceipt,
  });
  assert.equal(reused.isError, true);
  assert.equal(calls.filter((c) => c.name === "updatePromoVideo").length, 1);
});

test("a promo save sends the revision it read, never the project timestamp", async () => {
  const project = { id: "p", updated_at: "t1", remotion_code: { scenes: [] } };
  for (const revision of ["r1", undefined]) {
    const { call, calls } = setup({ getPromoVideo: { project, revision } });
    const read = await call("get_promo_video", { generationId: projectId });
    assert.equal(read.structuredContent.data.revision, undefined);
    await call("update_promo_video", {
      projectId,
      config: { scenes: [] },
      readReceipt: read.structuredContent.data.readReceipt,
    });
    const body = calls.at(-1)!.args[0] as Record<string, unknown>;
    assert.equal(body.expectedRevision, revision);
    assert.equal("expectedRevision" in body, revision !== undefined);
  }
});

test("update surfaces every server validation issue to the agent", async () => {
  const { call } = setup({
    updatePromoVideo: () => {
      throw new AppLaunchFlowApiError("Invalid video config", 400, {
        error: "Invalid video config: scenes.1.content.title: Invalid input",
        code: "VALIDATION_ERROR",
        details: [
          {
            path: ["scenes", 1, "content", "title"],
            message: "Invalid input: expected string, received undefined",
          },
        ],
      });
    },
  });
  const read = await call("get_promo_video", { generationId: projectId });
  const result = await call("update_promo_video", {
    projectId,
    config: { scenes: [] },
    readReceipt: read.structuredContent.data.readReceipt,
  });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /scenes\.1\.content\.title/);
});

test("preview returns the PNG as image content with its timing", async () => {
  const png = Buffer.from("png").toString("base64");
  const { call, calls } = setup({
    previewPromoVideo: {
      mimeType: "image/png",
      png,
      frame: 135,
      timeSeconds: 4.5,
      durationInFrames: 450,
      fps: 30,
      sceneIndex: 2,
      sceneType: "feature",
      format: "appStore:default",
      width: 443,
      height: 960,
      language: "en",
    },
  });
  const result = await call("preview_promo_video", {
    projectId,
    sceneIndex: 2,
  });
  assert.equal(result.content[0].type, "image");
  assert.equal(result.content[0].data, png);
  assert.match(
    result.content[1].text,
    /frame 135 \(4\.50 s of 15\.00 s\), scene 2/,
  );
  assert.equal(result.structuredContent, undefined);
  assert.deepEqual(calls[0].args[0], { projectId, sceneIndex: 2 });

  const bad = setup({ previewPromoVideo: { mimeType: "image/png", png: "" } });
  assert.equal(
    (await bad.call("preview_promo_video", { projectId })).isError,
    true,
  );
});

test("export defaults to the video's format and polling resolves a download URL", async () => {
  const { call, calls } = setup({
    exportPromoVideo: {
      status: "queued",
      exportJobId: "11111111-1111-4111-8111-111111111111",
    },
    getExport: {
      export: { status: "completed", progress: 1 },
      downloadUrl: "/api/v1/export-history/h1/download",
    },
    getDownloadLink: { url: "https://s3.test/video.mp4", expiresAt: "soon" },
  });
  const queued = await call("export_promo_video", {
    projectId,
    language: "de",
    quality: "720p",
    idempotencyKey: "export-key-1",
  });
  assert.equal(
    queued.structuredContent.data.exportId,
    "11111111-1111-4111-8111-111111111111",
  );
  const exportCall = calls.find((c) => c.name === "exportPromoVideo")!;
  assert.deepEqual(exportCall.args, [
    {
      projectId,
      variantId: undefined,
      language: "de",
      options: {
        category: "social",
        size: "9:16",
        format: "mp4",
        quality: "720p",
      },
    },
    "export-key-1",
  ]);

  const done = await call("get_promo_video_export", {
    exportId: "11111111-1111-4111-8111-111111111111",
  });
  assert.equal(done.structuredContent.data.status, "completed");
  assert.equal(
    done.structuredContent.data.downloadUrl,
    "https://s3.test/video.mp4",
  );
  assert.deepEqual(calls.find((c) => c.name === "getDownloadLink")!.args, [
    "/api/v1/export-history/h1/download",
  ]);
});

test("over-length video export points to browser export without suggesting design edits", async () => {
  const { call, calls } = setup({
    exportPromoVideo: () => {
      throw new Error("Server exports must be under 30 seconds.");
    },
  });
  const result = await call("export_promo_video", {
    projectId,
    category: "social",
    size: "9:16",
    idempotencyKey: "export-key-1",
  });
  assert.equal(result.isError, true);
  assert.match(result.structuredContent.error.message, /use "On your device"/);
  assert.doesNotMatch(
    result.structuredContent.error.message,
    /update_promo_video/,
  );
  assert.deepEqual(
    calls.map(({ name }) => name),
    ["exportPromoVideo"],
  );
});

test("translate sends the batch request and generate accepts device type and 1-10 screenshots", async () => {
  const { call, calls } = setup({
    translatePromoVideo: {
      variantId: "v",
      sourceLanguage: "en",
      availableLanguages: ["en", "de"],
      results: [{ language: "de", success: true }],
    },
  });
  const result = await call("translate_promo_video", {
    projectId,
    targetLanguages: ["de"],
  });
  assert.equal(result.structuredContent.data.availableLanguages[1], "de");
  assert.deepEqual(calls[0].args[0], {
    generationId: projectId,
    variantId: undefined,
    targetLanguages: ["de"],
  });

  const server = new McpServer({ name: "schema", version: "1" });
  registerPromoVideoTools(server, {
    credentials: { token: "t", baseUrl: "http://x" },
  } as unknown as AppLaunchFlowClient);
  const generate = (
    server as unknown as {
      _registeredTools: Record<
        string,
        { inputSchema: { safeParse(v: unknown): { success: boolean } } }
      >;
    }
  )._registeredTools.generate_promo_video;
  const parse = (value: unknown) =>
    generate.inputSchema.safeParse(value).success;
  assert.equal(
    parse({
      projectId,
      deviceType: "tablet",
      selectedScreenshotPaths: ["tablet/ios/a.png"],
    }),
    true,
  );
  assert.equal(
    parse({
      projectId,
      selectedScreenshotPaths: Array.from({ length: 11 }, (_, i) => `${i}.png`),
    }),
    false,
  );
  assert.equal(parse({ projectId, deviceType: "watch" }), false);
});

test("local review keeps the signed playback data widget-only", async () => {
  const payload = {
    mode: "review",
    projectId,
    frames: [12, 18],
    width: 1080,
    height: 1920,
    sceneIndex: 0,
    config: { scenes: [{}] },
    screenshotUrls: ["https://signed.invalid/token"],
  };
  const { call, calls } = setup({ requestJson: payload });
  const result = await call("review_promo_video", {
    projectId,
    frames: [12, 18],
  });
  const { videoReview, ...playback } = result._meta.promoVideoPicker;
  assert.deepEqual(playback, payload);
  assert.match(videoReview.snapshotId, /^[0-9a-f-]{36}$/);
  assert.ok(videoReview.expiresAt > Date.now());
  assert.deepEqual(result.structuredContent.data.review, {
    projectId,
    snapshotId: videoReview.snapshotId,
    waitForVideo: true,
  });
  assert.match(result.content[0].text, /view_review_snapshot/);
  assert.doesNotMatch(
    result.content[0].text,
    /Send frames|click|ask the user/i,
  );
  assert.deepEqual(result.structuredContent.data.frames, [12, 18]);
  assert.doesNotMatch(JSON.stringify(result.content), /signed.invalid/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, "requestJson");
  assert.equal(
    (calls[0].args[1] as { body: { mode: string } }).body.mode,
    "client",
  );
  assert.equal(
    (
      await call("review_promo_video", {
        projectId,
        strip: "transition",
        frames: [0],
      })
    ).isError,
    true,
  );
  assert.equal(calls.length, 1);
});

test("motion plans are proposals, never an update or export", async () => {
  const config = { version: 3, scenes: [{ motion: { camera: {} } }] };
  const { call, calls } = setup({
    requestJson: {
      mode: "review",
      projectId,
      frames: [10],
      proposal: { order: [0] },
      config,
    },
  });
  const result = await call("plan_promo_motion", {
    projectId,
    plan: { style: "gentle" },
  });
  assert.deepEqual(result.structuredContent.data.config, config);
  assert.equal(
    result.structuredContent.data.review.snapshotId,
    result._meta.promoVideoPicker.videoReview.snapshotId,
  );
  assert.deepEqual(
    calls.map((c) => c.name),
    ["requestJson"],
  );
  assert.ok((await call("update_promo_video", { projectId, config })).isError);
});
