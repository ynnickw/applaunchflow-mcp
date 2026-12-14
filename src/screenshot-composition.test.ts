import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import sharp from "sharp";
import { createAppLaunchFlowServer } from "./index.js";
import catalog from "./resources/editor-catalog.generated.json" with { type: "json" };
import motifs from "./resources/screenshot-motifs.json" with { type: "json" };
import {
  composeLayout,
  compositionSchema,
} from "./tools/screenshot-composition.js";
import { motifUpload } from "./tools/screenshot-motifs.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const variantId = "00000000-0000-4000-8000-000000000002";
const tabletLayout = {
  template: "default",
  platform: "ios",
  canvasWidth: 2048,
  canvasHeight: 2732,
  backgroundColor: "#ffffff",
  screens: [],
};
const source = "mobile/ios/one.png";
const focus = { x: 0.1, y: 0.4, width: 0.6, height: 0.1 };
const name = "compose_screenshot_layout";

async function connect(t: test.TestContext, hosted = true) {
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://dashboard.test", token: "synthetic" },
    { hosted },
  );
  const client = new Client({ name: "composition", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(a), server.connect(b)]);
  t.after(async () => {
    await client.close();
    await server.close();
  });
  const call = (tool: string, args: Record<string, unknown>) =>
    client.callTool({ name: tool, arguments: args });
  const data = async (tool: string, args: Record<string, unknown>) => {
    const result = await call(tool, args);
    assert.ok(!result.isError, JSON.stringify(result.content).slice(0, 500));
    return (result.structuredContent as { data: unknown }).data;
  };
  return { client, call, data };
}

type Brief = {
  panels: {
    panel: number;
    copy: { suggestedCharactersPerLine: number[] }[];
    sources: number;
    artwork: { slot: string; screenshotMotif?: string; required: boolean }[];
    focus?: string;
  }[];
};

test("all 20 directions compose from their public briefs without network access, private assets or a project", async (t) => {
  const network = t.mock.method(globalThis, "fetch", async () => {
    throw Error("Unexpected network access");
  });
  const { client, data } = await connect(t);
  const tool = (await client.listTools()).tools.find((t) => t.name === name);
  assert.equal(tool?.annotations?.readOnlyHint, true);
  const { directions } = (await data(name, {})) as {
    directions: { direction: string; galleryExample: string }[];
  };
  assert.equal(directions.length, 20);
  assert.equal(
    directions.find((d) => d.galleryExample === "Rook")?.direction,
    "field-guide",
  );
  const bundled = JSON.stringify(catalog);
  const usedMotifs = new Set<string>();
  let panelsSeen = 0,
    spotlights = 0,
    detached = 0,
    slots = 0;
  for (const { direction } of directions) {
    const brief = (await data(name, { direction })) as Brief;
    assert.equal(brief.panels.length, 5);
    const panels = brief.panels.map((p) => ({
      panel: p.panel,
      sources: Array.from(
        { length: p.sources },
        (_, i) => `mobile/ios/${p.panel}-${i}.png`,
      ),
      copy: p.copy.map((c) =>
        c.suggestedCharactersPerLine.map(() => "Hello").join("\n"),
      ),
      artwork: Object.fromEntries(
        p.artwork.map((a) => {
          if (a.screenshotMotif) {
            usedMotifs.add(a.screenshotMotif);
            slots++;
          }
          return [
            a.slot,
            `illustrations/${a.screenshotMotif ?? "subject"}.png`,
          ];
        }),
      ),
      ...(p.focus ? { focus } : {}),
    }));
    const { layout } = (await data(name, { direction, panels })) as {
      layout: ReturnType<typeof composeLayout>;
    };
    assert.equal(layout.screens.length, 5);
    assert.doesNotMatch(
      JSON.stringify(layout),
      /signedUrl|imageUrl|\/source\/|file:|https?:|screenshotMotif|suggestedCharactersPerLine/,
    );
    const ids: string[] = [];
    for (const [i, s] of layout.screens.entries()) {
      panelsSeen++;
      assert.equal(s.index, i);
      const devices = [...s.screenshots];
      for (const m of s.magnifiers) {
        spotlights++;
        if (m.detachedSource) {
          devices.push(m.detachedSource);
          detached++;
          assert.equal(s.screenshots.length, 0);
        }
        assert.equal(m.screenshotId, devices[0].id);
        assert.deepEqual(m.sourceRegion, focus);
      }
      ids.push(
        s.id,
        ...[...s.texts, ...s.illustrations, ...devices, ...s.magnifiers].map(
          (x) => x.id,
        ),
      );
      assert.deepEqual(
        devices.map((d) => d.path),
        panels[i].sources,
      );
      for (const d of devices)
        assert.match(JSON.stringify(d), /iphone-17-pro|handheld-/);
      for (const a of s.illustrations) {
        if (a.path.startsWith("/")) assert.ok(bundled.includes(a.path), a.path);
        else assert.ok(Object.values(panels[i].artwork).includes(a.path));
      }
      for (const t of s.texts)
        for (const p of t.richContent.content)
          assert.equal(p.content[0].text, "Hello");
    }
    assert.equal(ids.length, new Set(ids).size);
  }
  assert.deepEqual(
    { panelsSeen, spotlights, detached, slots },
    { panelsSeen: 100, spotlights: 12, detached: 3, slots: 68 },
  );
  assert.equal(usedMotifs.size, 64);
  assert.deepEqual(usedMotifs, new Set(Object.keys(motifs)));
  assert.equal(network.mock.callCount(), 0);
});

test("bundled artwork preserves transparency and recolors without changing the original", async () => {
  const id = "field-guide-1-plate";
  const first = await motifUpload(id);
  const second = await motifUpload(id, { "#153f30": "#ff0000" });
  assert.equal(second.contentType, "image/png");
  assert.deepEqual((await motifUpload(id)).buffer, first.buffer);
  const { data, info } = await sharp(second.buffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [1290, 2796]);
  assert.equal(data[3], 0);
  const pixel = (192 * info.width + 500) * 4;
  assert.deepEqual([...data.subarray(pixel, pixel + 4)], [255, 0, 0, 255]);
  await assert.rejects(motifUpload("../private"));
  await assert.rejects(
    motifUpload(id, { "#153f30": "url(https://invalid.test)" }),
  );
});

test("the skill example composes, uploads a motif, previews and saves the same editable design", async (t) => {
  const posts: Record<string, unknown>[] = [];
  let uploaded = false;
  t.mock.method(
    globalThis,
    "fetch",
    async (url: unknown, init?: RequestInit) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith("/signed-url")) {
        const body = JSON.parse(String(init?.body));
        assert.match(body.filename, /greenhouse-3-ruler\.png$/);
        assert.equal(body.contentType, "image/png");
        return Response.json({
          uploadUrl: "https://storage.test/upload",
          path: "illustrations/ruler.png",
          filename: body.filename,
          subfolder: "illustrations",
        });
      }
      if (path === "/upload") {
        assert.equal(init?.method, "PUT");
        uploaded = true;
        return new Response("");
      }
      if (init?.method !== "POST")
        return Response.json({ tablet_layout: tabletLayout });
      posts.push(JSON.parse(String(init.body)));
      if (path.endsWith("/preview"))
        return Response.json({
          projectId,
          draft: true,
          variantId: null,
          platform: "ios",
          device: "phone",
          language: "en",
          size: "canvas",
          clientLayout: posts.at(-1)?.layout,
          screens: [0],
          formatId: null,
        });
      return Response.json({ success: true });
    },
  );
  const { call, data } = await connect(t);
  const guide = readFileSync(
    new URL(
      "../plugins/claude/skills/applaunchflow/references/custom-screenshots.md",
      import.meta.url,
    ),
    "utf8",
  );
  const composition = compositionSchema.parse(
    JSON.parse(guide.split("```json")[1].split("```")[0]),
  );
  const asset = (await data("upload_asset", {
    projectId,
    fileType: "illustration",
    source: {
      screenshotMotif: "greenhouse-3-ruler",
      colors: composition.colors,
    },
  })) as { path: string };
  assert.ok(uploaded);
  assert.equal(asset.path, composition.panels[2].artwork?.ruler);
  const { layout } = (await data(name, composition)) as {
    layout: ReturnType<typeof composeLayout>;
  };
  assert.equal(layout.screens[1].backgroundColor, "#173f38");
  assert.equal(
    layout.screens[0].texts[0].richContent.content[1].content[0].text,
    "time",
  );
  assert.equal(posts.length, 0);
  const preview = await call("preview_layout", {
    projectId,
    layout: { composition },
    screens: [0],
  });
  assert.equal(preview.isError, undefined);
  assert.ok(preview._meta?.layoutResult);
  assert.equal(preview.content.at(-1)?.type, "text");
  assert.equal(posts[0].clientPreview, true);
  assert.equal("format" in posts[0], false);
  assert.deepEqual(posts[0].layout, layout);
  assert.equal(posts[0].platform, "ios");
  assert.equal(posts[0].device, "phone");
  await data("save_layout", {
    projectId,
    variantId,
    language: "en",
    mobileLayout: { composition },
    tabletLayout,
  });
  assert.equal(posts.length, 2);
  assert.deepEqual(posts[1].mobileLayout, layout);
  assert.deepEqual(posts[1].tabletLayout, tabletLayout);
  assert.equal(posts[1].variantId, variantId);
  assert.equal("formatLayouts" in posts[1], false);
});

test("repeated panels get independent IDs, art, custom type and palette without changing the next draft", () => {
  const panel = { panel: 2, copy: ["Water on\ntime"], sources: [source] };
  const original = { direction: "greenhouse", panels: [panel] };
  const draft = composeLayout({
    ...original,
    titleFont: "Inter",
    colors: { "#dcf0e5": "#111222" },
    panels: [{ ...panel, titleScale: 0.8 }, panel],
  });
  const normal = composeLayout(original);
  const [a, b] = draft.screens;
  assert.notEqual(a.screenshots[0].id, b.screenshots[0].id);
  assert.notEqual(a.texts[0].id, b.texts[0].id);
  assert.equal(a.backgroundColor, "#111222");
  assert.equal(normal.screens[0].backgroundColor, "#dcf0e5");
  assert.equal(a.texts[0].richContent.attrs.defaultFontFamily, "Inter");
  assert.equal(
    a.texts[0].richContent.attrs.defaultFontSize,
    Math.round(b.texts[0].richContent.attrs.defaultFontSize * 0.8),
  );
  assert.ok(!JSON.stringify(draft).includes("Rook"));
  assert.throws(
    () => composeLayout({ ...original, colors: { "#112234": "#aaaaaa" } }),
    /palette/,
  );
});

test("bad bindings, mixed drafts, unsafe paths and unsupported targets fail before I/O", async (t) => {
  const network = t.mock.method(globalThis, "fetch", async () => {
    throw Error("Unexpected request");
  });
  const { call } = await connect(t, false);
  const panel = { panel: 3, copy: ["Check\nfit"], sources: [source], focus };
  const composition = { direction: "drop-label", panels: [panel] };
  for (const bad of [
    { direction: "__proto__" },
    { panels: [panel] },
    { direction: "banknote", panels: [{ panel: 2 }] },
    {
      direction: "greenhouse",
      panels: [{ panel: 1, copy: ["Title", "Label"] }],
    },
    ...[
      { sources: [] },
      { copy: [] },
      { titleScale: 0.1 },
      { copy: ["A\nB\nC"] },
      { focus: undefined },
      { focus: { ...focus, x: 0.9 } },
      { artwork: { unexpected: "illustrations/x.png" } },
      ...[
        "mobile/../secret",
        "mobile/android/ui.png",
        "mobile/ios/a.png?token=x",
        "https://example.com/a",
        "/source/a.png",
      ].map((path) => ({ sources: [path] })),
    ].map((change) => ({ ...composition, panels: [{ ...panel, ...change }] })),
  ])
    assert.equal((await call(name, bad)).isError, true, JSON.stringify(bad));
  for (const bad of [
    { device: "tablet" },
    { platform: "android" },
    { screens: [1] },
    { layout: { composition, ...composeLayout(composition) } },
  ])
    assert.equal(
      (
        await call("preview_layout", {
          projectId,
          layout: { composition },
          ...bad,
        })
      ).isError,
      true,
    );
  for (const bad of [
    { variantId: undefined },
    { mobileLayout: { composition, screens: [] } },
    { mobileLayout: { composition: { ...composition, panels: [] } } },
  ])
    assert.equal(
      (
        await call("save_layout", {
          projectId,
          language: "en",
          variantId,
          mobileLayout: { composition },
          tabletLayout,
          ...bad,
        })
      ).isError,
      true,
    );
  for (const bad of [
    { fileType: "logo" },
    { source: { screenshotMotif: "../bad" } },
    {
      source: {
        screenshotMotif: "greenhouse-3-ruler",
        url: "https://example.com",
      },
    },
  ])
    assert.equal(
      (
        await call("upload_asset", {
          projectId,
          fileType: "illustration",
          source: { screenshotMotif: "greenhouse-3-ruler" },
          ...bad,
        })
      ).isError,
      true,
    );
  assert.equal(network.mock.callCount(), 0);
});
