import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { connectTestClient } from "./test-client.js";
import { compositionSchema } from "./tools/screenshot-composition.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const variantId = "00000000-0000-4000-8000-000000000002";
const name = "compose_screenshot_layout";

async function connect(t: test.TestContext, hosted = true) {
  const { client, close } = await connectTestClient(
    { baseUrl: "https://dashboard.test", token: "synthetic" },
    { hosted },
  );
  t.after(close);
  const call = (tool: string, args: Record<string, unknown>) =>
    client.callTool({ name: tool, arguments: args });
  const data = async (tool: string, args: Record<string, unknown>) => {
    const result = await call(tool, args);
    assert.ok(!result.isError, JSON.stringify(result.content).slice(0, 500));
    return (result.structuredContent as { data: unknown }).data;
  };
  return { client, call, data };
}

const gallery = {
  direction: "greenhouse",
  panels: [
    {
      panel: 3,
      sources: ["tablet/android/one.png"],
      copy: ["Hello"],
      artwork: { ruler: { annotationId: "sprig" } },
    },
  ],
};
function mockDashboard(t: test.TestContext, image = "/9j/2Q==") {
  const calls: { path: string; body: any }[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (url: unknown, init?: RequestInit) => {
      const u = new URL(String(url));
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ path: u.pathname, body });
      if (u.pathname === "/api/v1/screenshots/compose") {
        if (!body)
          return Response.json(
            u.searchParams.has("direction")
              ? { direction: "greenhouse", panels: [] }
              : { directions: [{ direction: "greenhouse" }] },
          );
        return Response.json({
          layout: {
            template: "studio",
            platform: body.platform,
            canvasWidth: 1234,
            canvasHeight: 1234,
            backgroundColor: "#111111",
            screens: [
              {
                id: "from-dashboard",
                device: body.device,
                format: body.formatId,
              },
            ],
          },
          warnings: [],
        });
      }
      if (u.pathname.endsWith("/preview"))
        return Response.json({
          projectId,
          draft: true,
          variantId: null,
          platform: body.platform,
          device: body.device,
          language: "en",
          size: "canvas",
          status:"ready",previewId:"a".repeat(64),image,
          screens: [0],
          formatId: null,
        });
      if (!body) return Response.json({ mobile_layout: { screens: [] } });
      return Response.json({ success: true });
    },
  );
  return calls;
}
test("the dashboard supplies gallery briefs, templates, native operations and the exact layout for compact previews and saves", async (t) => {
  const calls = mockDashboard(t);
  const { data, client } = await connect(t);
  assert.equal(
    (await client.listTools()).tools.find((t) => t.name === name)?.annotations
      ?.readOnlyHint,
    true,
  );
  assert.ok(((await data(name, {})) as any).directions.length);
  assert.equal(
    ((await data(name, { direction: "greenhouse" })) as any).direction,
    "greenhouse",
  );
  const composition = { ...gallery, formatId: "android-tablet-play" };
  const { layout } = (await data(name, composition)) as any;
  assert.deepEqual(calls.at(-1)?.body, {
    source: gallery,
    platform: "android",
    device: "tablet",
    formatId: composition.formatId,
  });
  await data("preview_layout", { projectId, layout: { composition } });
  assert.deepEqual(calls.at(-1)?.body.layout, layout);
  assert.equal(calls.at(-1)?.body.device, "tablet");
  assert.equal(calls.at(-1)?.body.platform, "android");
  const compact = (device: string) => ({
    composition: {
      direction: "greenhouse",
      panels: [
        { panel: 2, copy: ["Hello"], sources: [device + "/ios/test.png"] },
      ],
    },
  });
  await data("save_layout", {
    projectId,
    language: "en",
    variantId,
    mobileLayout: compact("mobile"),
    tabletLayout: compact("tablet"),
    desktopLayout: compact("desktop"),
    formatLayouts: { "android-tablet-play": { composition } },
  });
  const saved = calls.find((c) => c.body?.mobileLayout)?.body;
  assert.deepEqual(saved.formatLayouts["android-tablet-play"], layout);
  assert.deepEqual(
    [saved.mobileLayout, saved.tabletLayout, saved.desktopLayout].map(
      (l) => l.screens[0].device,
    ),
    ["phone", "tablet", "desktop"],
  );
  const template = {
    templateId: "studio",
    sources: ["desktop/android/test.png"],
  };
  await data(name, { ...template, device: "desktop", platform: "android" });
  assert.deepEqual(calls.at(-1)?.body.source, template);
  const operations = [
    {
      type: "update_node",
      target: { nodeType: "screen", screens: [0] },
      changes: { backgroundColor: "#ffffff" },
    },
  ];
  await data(name, { layout, device: "tablet", operations });
  assert.deepEqual(calls.at(-1)?.body, {
    device: "tablet",
    platform: "android",
    source: { layout },
    operations,
  });
});
test("the shipped skill passes dashboard asset bindings unchanged", async (t) => {
  const calls = mockDashboard(t);
  const { data } = await connect(t);
  const guide = readFileSync(
    new URL(
      "../plugins/claude/skills/applaunchflow/references/custom-screenshots.md",
      import.meta.url,
    ),
    "utf8",
  );
  const example = guide.split(/^## /m).find((section) => section.startsWith("Build a draft"));
  assert.ok(example, "Missing draft example in the Claude guide");
  assert.match(example, /Panel 2.*`sources`.*Panel 1.*`feature`.*Panel 3.*`ruler`/s);
  const source = compositionSchema.parse({
    direction: "greenhouse",
    colors: { "#143e2b": "#173f38" },
    panels: [
      { panel: 2, sources: ["mobile/ios/today.png"], copy: ["Water on\ntime"] },
      {
        panel: 1,
        copy: ["Fresh\nherbs", "YOUR KITCHEN GARDEN"],
        artwork: { feature: "illustrations/basil.png" },
      },
      {
        panel: 3,
        sources: ["mobile/ios/growth.png"],
        copy: ["See new\nleaves"],
        artwork: { ruler: { annotationId: "sprig", primaryColor: "#173f38" } },
      },
    ],
  });
  for (const value of [source.direction, "#143e2b", "#173f38", "sprig"]) {
    assert.ok(value && example.includes(value), `Guide is missing ${value}`);
  }
  await data(name, source);
  assert.deepEqual(calls[0].body.source, source);
  assert.equal(calls.length, 1);
});
test("mixed inputs, unsafe assets and mismatched save slots are rejected without writes", async (t) => {
  const calls = mockDashboard(t);
  const { call } = await connect(t);
  for (const args of [
    { ...gallery, templateId: "studio" },
    { ...gallery, device: "desktop", formatId: "android-tablet-play" },
    {
      ...gallery,
      panels: [{ panel: 1, artwork: { plate: { sharedPath: "../bad" } } }],
    },
    { ...gallery, panels: [{ panel: 1, sources: ["https://bad.test/a"] }] },
  ])
    assert.equal((await call(name, args)).isError, true);
  for (const composition of [
    { ...gallery, device: "tablet" },
    { ...gallery, formatId: "android-play-high" },
  ])
    assert.equal(
      (
        await call("save_layout", {
          projectId,
          language: "en",
          variantId,
          mobileLayout: { composition },
          tabletLayout: {},
        })
      ).isError,
      true,
    );
  assert.equal(
    (
      await call("save_layout", {
        projectId,
        language: "en",
        mobileLayout: {},
        tabletLayout: { composition: gallery },
      })
    ).isError,
    true,
  );
  assert.equal(
    (
      await call("upload_asset", {
        projectId,
        fileType: "illustration",
        source: { screenshotMotif: "greenhouse-3-ruler" },
      })
    ).isError,
    true,
  );
  assert.equal(calls.length, 0);
});

test("Android draft revisions, previews and saves keep the authored platform", async (t) => {
  const { default: sharp } = await import("sharp");
  const jpeg = await sharp({create:{width:90,height:160,channels:3,background:"white"}}).jpeg().toBuffer();
  const calls = mockDashboard(t, jpeg.toString("base64"));
  const { data, call } = await connect(t, false);
  const layout = {
    template: "studio", platform: "android", canvasWidth: 2160, canvasHeight: 3840,
    backgroundColor: "#ffffff", screens: [{ id: "phone" }],
  };
  const shared = { ...layout, platform: "both" };
  assert.equal((await call("screenshot_draft", {projectId, layout: shared})).isError, true);
  assert.equal((await call("screenshot_draft", {projectId, layout, platform: "ios"})).isError, true);
  assert.equal(calls.some(c => c.path.endsWith("/compose")), false);
  const first = await data("screenshot_draft", { projectId, layout }) as { draft: unknown };
  assert.equal(calls.find(c => c.path.endsWith("/compose"))?.body.platform, "android");
  const next = await data("screenshot_draft", { projectId, draft: first.draft, fork: true }) as { draft: unknown };
  const draft = next.draft;
  assert.equal(calls.at(-1)?.body.platform, "android");
  const conflict = await call("preview_screenshot_set", { projectId, draft, platform: "ios" });
  assert.equal(conflict.isError, true);
  assert.equal(calls.some(c => c.path.endsWith("/preview")), false);
  await data("preview_screenshot_set", { projectId, draft });
  assert.equal(calls.at(-1)?.body.layout.platform, "android");
  const comparison = await call("compare_screenshot_designs", {projectId, drafts:[draft]});
  assert.ok(!comparison.isError, JSON.stringify(comparison.content).slice(0,200));
  assert.equal(calls.at(-1)?.body.platform, "android");
  await data("save_layout", { generationId: projectId, variantId, language: "en", mobileLayout: { draft }, tabletLayout: layout });
  assert.equal(calls.at(-1)?.body.mobileLayout.platform, "android");
});

test("compact Play layouts inherit Android from scoped capture paths", async (t) => {
  const calls = mockDashboard(t);
  const { data, call } = await connect(t);
  await data(name, { ...gallery, device: "tablet" });
  assert.equal(calls.at(-1)?.body.platform, "android");
  await data(name, { templateId: "default", sources: ["mobile/android/a.png"] });
  assert.equal(calls.at(-1)?.body.platform, "android");
  const before = calls.length;
  const ambiguous = await call("save_layout", {
    generationId: projectId, variantId, language: "en",
    mobileLayout: { composition: { ...gallery, panels: [{ panel: 2, sources: ["mobile/a.png"] }] } },
    tabletLayout: {},
  });
  assert.equal(ambiguous.isError, true);
  assert.match(JSON.stringify(ambiguous.content), /composition.platform/);
  const result = await call(name, {templateId: "default", sources: ["mobile/android/a.png", "mobile/ios/b.png"]});
  assert.equal(result.isError, true);
  assert.equal(calls.length, before);
});
