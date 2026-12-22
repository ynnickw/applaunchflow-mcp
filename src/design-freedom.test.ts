import assert from "node:assert/strict";
import test from "node:test";
import type { AppLaunchFlowClient } from "./client/api.js";
import {
  editDocument,
  operation,
  type Doc,
  type Op,
} from "./tools/design-operations.js";
import {
  applyDesignOperations,
  completeDraft,
  hideStoreBadges,
} from "./tools/design-semantics.js";
import { previewChecks, reviewLayout } from "./tools/design-review.js";
import { zoomLayout } from "./tools/design-zoom.js";

const headline = (id: string, text: string): Doc => ({
  id,
  type: "title",
  position: { x: 100, y: 100 },
  width: 1000,
  zIndex: 2,
  richContent: {
    type: "doc",
    attrs: { defaultFontSize: 100, defaultColor: "#111111" },
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  },
});
const design = (overrides: Doc = {}): Doc => ({
  template: "default",
  platform: "ios",
  canvasWidth: 1290,
  canvasHeight: 2796,
  backgroundColor: "#ffffff",
  screens: [0, 1].map((index) => ({
    id: `s${index}`,
    index,
    screenType: 0,
    texts: [headline(`t${index}`, "Track every run")],
    screenshots: [
      {
        id: `p${index}`,
        path: "mobile/ios/a.png",
        position: { x: 645, y: 1800 },
        rotation: 0,
        scale: 2.6,
        zIndex: 1,
        model3D: {
          modelId: "iphone-17-pro",
          finish: "black",
          rotationX: 0,
          rotationY: 0,
          rotationZ: 0,
        },
      },
    ],
  })),
  ...overrides,
});
const ops = (...items: Doc[]): Op[] => items.map((item) => operation.parse(item));
const edit = (doc: Doc, ...items: Doc[]) => editDocument(doc, ops(...items));

function composer(run: (body: Doc) => Doc) {
  const calls: Doc[] = [];
  const client = {
    composeScreenshotLayout: async (body: Doc) => {
      calls.push(structuredClone(body));
      return { warnings: [], ...run(body) };
    },
  } as unknown as AppLaunchFlowClient;
  return { calls, client };
}

test("elements need no id or defaults and one matched phrase can be restyled", () => {
  const { doc } = edit(
    design(),
    { action: "add_node", screen: 0, nodeType: "text", node: { text: "New" } },
    { action: "add_node", screen: 0, nodeType: "text", node: { text: "Two" } },
    { action: "add_node", screen: 1, nodeType: "blob", node: {} },
    { action: "style_text", match: "every run", color: "#FF5500" },
  );
  const [title, first, second] = doc.screens[0].texts;
  assert.deepEqual([first.id, second.id], ["text-1", "text-2"]);
  assert.ok(first.richContent.attrs.defaultFontSize > 0);
  assert.ok(second.zIndex > first.zIndex);
  assert.deepEqual(
    title.richContent.content[0].content.map((run: Doc) => [
      run.text,
      run.marks?.[0].attrs.color,
    ]),
    [
      ["Track ", undefined],
      ["every run", "#FF5500"],
    ],
  );
  const [blob] = doc.screens[1].blobs;
  assert.equal(blob.position.x, (1290 - blob.width) / 2);
  const [review] = edit(design(), {
    action: "add_node",
    screen: 0,
    nodeType: "rating",
    node: { presentation: "review-card", label: "Love it\nAlex" },
  }).doc.screens[0].ratings;
  assert.ok(Math.abs(review.position.x * 2 + review.size * 2.4 - 1290) <= 2);
});

test("shapes of a new screen start behind its text and devices", () => {
  const { doc } = edit(design(), {
    action: "add_node",
    nodeType: "screen",
    node: {
      id: "new",
      texts: [{ text: "Hi" }],
      screenshots: [{ path: "mobile/ios/a.png" }],
      blobs: [{ color: "#ff0000" }],
    },
  });
  const [{ texts, screenshots, blobs }] = doc.screens.slice(-1);
  assert.ok(blobs[0].zIndex < texts[0].zIndex);
  assert.ok(blobs[0].zIndex < screenshots[0].zIndex);
});

test("a chosen pill color is kept and a wordmark without a theme warns", () => {
  const { doc, warnings } = edit(
    design(),
    {
      action: "add_node",
      screen: 0,
      nodeType: "pill",
      node: { id: "free", text: "Free", backgroundColor: "#eeeeee", textColor: "#dddddd" },
    },
    { action: "add_node", screen: 1, nodeType: "logo", node: { text: "Stride" } },
  );
  const [pill] = doc.screens[0].pills;
  assert.equal(pill.backgroundColor, "#eeeeee");
  assert.equal(pill.minSurfaceContrast, 1);
  assert.equal(pill.richContent.attrs.defaultColor, "#dddddd");
  assert.match(warnings.join(), /may be invisible/);
});

test("aligning a headline with a device lines up their centers", () => {
  const { doc } = edit(design(), {
    action: "align",
    screen: 0,
    nodeIds: ["p0", "t0"],
    axis: "x",
  });
  const [{ texts, screenshots }] = doc.screens;
  assert.equal(texts[0].position.x + texts[0].width / 2, screenshots[0].position.x);
});

test("changing the device model keeps the visible size and its companion frame", () => {
  const { doc } = edit(design(), {
    action: "update_node",
    screen: 0,
    nodeId: "p0",
    changes: { "model3D.modelId": "ipad-pro", "model3D.rotationY": 0.3 },
  });
  const [shot] = doc.screens[0].screenshots;
  assert.equal(shot.tabletId, "ipad");
  assert.equal(shot.model3D.rotationY, 0.3);
  assert.ok(shot.scale < 2.6 && shot.scale > 1.5, String(shot.scale));
  const back = edit(doc, {
    action: "update_node",
    screen: 0,
    nodeId: "p0",
    changes: { "model3D.modelId": "iphone-17-pro" },
  }).doc.screens[0].screenshots[0];
  assert.equal(back.tabletId, undefined);
  assert.ok(Math.abs(back.scale - 2.6) < 0.01);
});

test("duplicated screens get fresh ids and keep internal references", () => {
  const source = design();
  source.screens[0].magnifiers = [
    { id: "m", screenshotId: "p0", position: { x: 1, y: 1 }, zIndex: 3 },
  ];
  const { doc, affected } = edit(source, { action: "duplicate", screen: 0 });
  const copy = doc.screens[1];
  assert.deepEqual(
    doc.screens.map((screen: Doc) => [screen.id, screen.index]),
    [
      ["s0", 0],
      ["s0-copy", 1],
      ["s1", 2],
    ],
  );
  assert.equal(copy.magnifiers[0].screenshotId, copy.screenshots[0].id);
  assert.notEqual(copy.screenshots[0].id, "p0");
  assert.deepEqual(affected, [0, 1, 2]);
});

test("unknown fields are kept but reported with the right name", () => {
  const { warnings } = edit(design(), {
    action: "update_node",
    screen: 0,
    nodeId: "p0",
    changes: { width: 400 },
  });
  assert.match(warnings.join(), /scale/);
  const video = editDocument(
    { scenes: [{ type: "hook", content: {} }], theme: {} },
    ops({ action: "update_scene", scene: 0, changes: { title: "Hi" } }),
    { video: true },
  );
  assert.match(video.warnings.join(), /title/);
});

test("a first theme does not recolor existing work", async () => {
  const { client, calls } = composer(({ source }) => ({
    layout: {
      ...source.layout,
      themeColors: { primary: "#123456", text: "#000000" },
      screens: source.layout.screens.map((screen: Doc) => ({
        ...screen,
        texts: [],
      })),
    },
  }));
  const source = design();
  const result = await applyDesignOperations(
    client,
    source,
    ops({ action: "update_layout", changes: { themeColors: { primary: "#123456" } } }),
  );
  assert.equal(calls.length, 1);
  assert.equal(result.doc.themeColors.primary, "#123456");
  assert.deepEqual(result.doc.screens, source.screens);
  assert.match(result.warnings.join(), /keep their colors/);
});

test("artwork ids resolve once and leave the rest of the element alone", async () => {
  const { client, calls } = composer(({ source, operations }) => {
    const layout = structuredClone(source.layout);
    for (const { target, changes } of operations)
      layout.screens[target.screens[0]].illustrations.push({
        ...changes.node,
        annotationId: undefined,
        path: "shared/arrow.svg",
      });
    return { layout };
  });
  const { doc } = await applyDesignOperations(
    client,
    design(),
    ops(
      {
        action: "add_node",
        screen: 0,
        nodeType: "illustration",
        node: { id: "arrow", annotationId: "arrow-1", position: { x: 5, y: 6 }, scale: 2 },
      },
      { action: "add_node", screen: 1, nodeType: "emoji", node: { emoji: "🏃" } },
    ),
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].operations.length, 1);
  const [art] = doc.screens[0].illustrations;
  assert.equal(art.path, "shared/arrow.svg");
  assert.equal(art.annotationId, undefined);
  assert.deepEqual([art.position, art.scale], [{ x: 5, y: 6 }, 2]);
});

test("a design written by hand is completed instead of rejected", async () => {
  const { client } = composer(({ source }) => ({ layout: source.layout }));
  const doc = await completeDraft(
    client,
    {
      template: "default",
      platform: "ios",
      canvasWidth: 1290,
      canvasHeight: 2796,
      backgroundColor: "#fff",
      screens: [{ texts: [{ text: "Hello", color: "#f50" }], emojis: [{ emoji: "🎯" }] }],
    },
    "phone",
    new Set(),
  );
  const [screen] = doc.screens;
  assert.equal(doc.backgroundColor, "#ffffff");
  assert.equal(screen.id, "screen-1");
  assert.equal(screen.texts[0].richContent.attrs.defaultColor, "#ff5500");
  assert.ok(screen.texts[0].id && screen.emojis[0].id);
});

test("store badges can be hidden for a renderer that rejects them", () => {
  const source = design();
  source.screens[0].illustrations = [
    { id: "badge", path: "/promovideo/AppStoreBadge.svg" },
    { id: "art", path: "illustrations/a.png" },
  ];
  const { doc, hidden } = hideStoreBadges(source);
  assert.deepEqual(hidden, ["badge"]);
  assert.deepEqual(
    doc.screens[0].illustrations.map((art: Doc) => art.id),
    ["art"],
  );
  assert.equal(source.screens[0].illustrations.length, 2);
  assert.equal(hideStoreBadges(design()).hidden.length, 0);
});

test("zoom crops one band without changing the design", () => {
  const source = design({
    backgroundGradient: {
      type: "linear",
      colors: ["#000000", "#ffffff"],
      direction: 180,
    },
  });
  const zoomed = zoomLayout(source, { y: 1398, height: 699 });
  assert.equal(zoomed.canvasHeight, 699);
  assert.equal(zoomed.screens[0].texts[0].position.y, 100 - 1398);
  const shade = Number.parseInt(zoomed.backgroundGradient.colors[4].slice(1, 3), 16);
  assert.ok(shade > 127 && shade < 200, String(shade));
  assert.equal(source.canvasHeight, 2796);
  assert.throws(() => zoomLayout(source, { y: 2700, height: 400 }), /inside/);
});

const wave = (extra: Doc = {}): Doc => ({
  action: "add_node",
  screen: 0,
  nodeType: "illustration",
  node: {
    id: "band",
    path: "/components/annotations/ribbon-sweep.svg",
    position: { x: 645, y: 1500 },
    primaryColor: "#c9a94a",
    ...extra,
  },
});
const wide = (count: number, overrides: Doc = {}): Doc =>
  design({
    screens: Array.from({ length: count }, (_, index) => ({
      ...design().screens[index % 2],
      id: `s${index}`,
      index,
    })),
    ...overrides,
  });

test("one band runs through the whole set as a single element behind everything", () => {
  const { doc, affected } = editDocument(
    wide(8),
    ops(wave(), {
      action: "extend_across_screens",
      screen: 0,
      nodeId: "band",
      screens: [0, 7],
    }),
  );
  const bands = doc.screens.flatMap((s: Doc) => s.illustrations ?? []);
  assert.equal(bands.length, 1);
  const [band] = bands;
  const strip = 8 * 1290 + 7 * 60;
  assert.ok(band.width <= 2700);
  assert.ok(Math.abs(band.width * band.scale - strip * 1.08) < 2);
  assert.ok(Math.abs(band.height * band.scale - 2796 * 0.3) < 2);
  assert.equal(band.position.x, strip / 2);
  assert.equal(band.position.y, 1500);
  assert.equal(band.overflow, true);
  assert.equal(band.primaryColor, "#c9a94a");
  assert.equal(doc.screenshotGap, undefined);
  for (const s of doc.screens)
    for (const n of [...s.texts, ...s.screenshots])
      assert.ok(n.zIndex > band.zIndex);
  assert.ok(doc.screens[0].texts[0].zIndex > doc.screens[0].screenshots[0].zIndex);
  assert.equal(affected.length, 8);
});

test("a band can start on any screen, keep its image ratio and cover only a part of the set", () => {
  const { doc } = editDocument(
    wide(6, { screenshotGap: false }),
    ops(
      { ...wave({ path: "illustrations/coaster.png", scale: 0.5, height: 800, width: 900 }), screen: 3 },
      { action: "extend_across_screens", screen: 3, nodeId: "band", screens: [2, 3, 4] },
    ),
  );
  const [band] = doc.screens[3].illustrations;
  assert.equal(band.width, 3 * 1290);
  assert.equal(band.height, 400);
  assert.equal(band.scale, 1);
  assert.equal(band.position.x, 645);
  assert.throws(
    () => editDocument(design(), ops({ action: "extend_across_screens", screen: 0, nodeId: "p0", screens: [0, 1] })),
    /Only illustrations and blobs/,
  );
  assert.throws(
    () => editDocument(design(), ops(wave(), { action: "extend_across_screens", screen: 0, nodeId: "band", screens: [0, 5] })),
    /Screen 5 does not exist/,
  );
});

test("hands and magnifiers continue on the next screen unless told otherwise", () => {
  const { doc } = editDocument(
    design(),
    ops(
      { action: "update_node", screen: 0, nodeId: "p0", changes: { variant3D: "handheld-ymsc3k" } },
      { action: "update_node", screen: 1, nodeId: "p1", changes: { variant3D: "handheld-ymsc3k", overflow: false } },
      { action: "add_node", screen: 1, nodeType: "screenshot", node: { id: "hand", path: "mobile/ios/b.png", variant3D: "handheld-ymsc3k" } },
      { action: "add_node", screen: 0, nodeType: "magnifier", node: { id: "mag", sourceRegion: { x: 0, y: 0, width: 1, height: 0.2 } } },
      { action: "add_node", screen: 0, nodeType: "screenshot", node: { id: "front", path: "mobile/ios/b.png" } },
    ),
  );
  const [first, second] = doc.screens;
  assert.equal(first.screenshots[0].overflow, true);
  assert.equal(second.screenshots[0].overflow, false);
  assert.equal(second.screenshots[1].overflow, true);
  assert.equal(first.magnifiers[0].overflow, true);
  assert.equal(first.screenshots[1].overflow, undefined);
});

test("only the screens an overflowing element reaches are rendered again", () => {
  const hand = edit(wide(6), {
    action: "update_node",
    screen: 2,
    nodeId: "p0",
    changes: { variant3D: "handheld-ymsc3k" },
  });
  assert.deepEqual(hand.affected, [1, 2, 3]);
  const banded = edit(
    wide(6),
    wave(),
    { action: "extend_across_screens", screen: 0, nodeId: "band", screens: [0, 5] },
  );
  assert.deepEqual(banded.affected, [0, 1, 2, 3, 4, 5]);
  const moved = edit(banded.doc, { action: "move_by", screen: 0, nodeId: "band", dx: 0, dy: 20 });
  assert.deepEqual(moved.affected, [0, 1, 2, 3, 4, 5]);
  const title = edit(hand.doc, { action: "set_headline", screen: 4, text: "Sleep well" });
  assert.deepEqual(title.affected, [4]);
});

test("artwork with an exact size is not scaled on top", () => {
  const add = (node: Doc) =>
    editDocument(design(), ops({ action: "add_node", screen: 0, nodeType: "illustration", node: { id: "art", path: "a.png", ...node } }))
      .doc.screens[0].illustrations[0].scale;
  assert.equal(add({ width: 600 }), 1);
  assert.equal(add({ height: 600, scale: 2 }), 2);
  assert.equal(add({}), undefined);
  const drawing = editDocument(
    design(),
    ops({ action: "add_node", screen: 0, nodeType: "illustration", node: { id: "art", annotationId: "wave-hill", width: 5400, height: 800 } }),
  ).doc.screens[0].illustrations[0];
  assert.deepEqual([drawing.width, drawing.height, drawing.scale], [2700, 400, 2]);
});

test("giving several screens their own picture warns about fixed, unconnected artwork", () => {
  const picture = (index: number) => ({
    action: "update_screen",
    screens: [index],
    changes: { backgroundImage: { storagePath: `backgrounds/${index}.png` } },
  });
  assert.equal(editDocument(design(), ops(picture(0))).warnings.length, 0);
  const { warnings } = editDocument(design(), ops(picture(0), picture(1)));
  assert.match(warnings.join(" "), /Screens 0, 1 each have their own full picture/);
});

test("review names the problems that used to need another round", () => {
  const codes = (layout: Doc) =>
    reviewLayout(layout, { brand: [], status: [] }).findings.map((f) => f.code);
  const plain = codes(wide(4));
  assert.ok(plain.includes("unconnected-set"));
  assert.ok(plain.includes("plain-set"));
  const connected = editDocument(
    wide(4),
    ops(wave(), { action: "extend_across_screens", screen: 0, nodeId: "band", screens: [0, 3] }),
  ).doc;
  const after = codes(connected);
  for (const code of ["unconnected-set", "plain-set", "artwork-over-ui", "sliced-artwork"])
    assert.ok(!after.includes(code), code);
  const pieces = wide(3);
  pieces.screens.forEach((s: Doc, i: number) => {
    s.illustrations = [{ id: `piece-${i}`, path: `illustrations/${i}.png`, width: 1290, position: { x: 645, y: 1398 }, zIndex: 0 }];
  });
  assert.ok(codes(pieces).includes("sliced-artwork"));
  const baked = wide(3);
  baked.screens.forEach((s: Doc, i: number) => {
    s.backgroundImage = { url: "", storagePath: `backgrounds/${i}.png` };
  });
  assert.ok(codes(baked).includes("separate-backgrounds"));
  const theme = wide(3, { themeColors: { primary: "#3b82f6", accent: "#3b82f6", text: "#111111" } });
  theme.screens[0].backgroundColor = "#e87722";
  assert.ok(codes(theme).includes("stale-theme"));
  theme.themeColors.accent = "#e87722";
  assert.ok(!codes(theme).includes("stale-theme"));
  theme.screens[1].backgroundColor = "#f2c230";
  assert.ok(!codes(theme).includes("stale-theme"));
  const covered = wide(3);
  covered.screens[1].illustrations = [{ id: "sticker", path: "illustrations/x.png", width: 700, position: { x: 645, y: 1700 }, zIndex: 9 }];
  assert.ok(codes(covered).includes("artwork-over-ui"));
  const hint = previewChecks(wide(4)).reviewHints ?? [];
  assert.ok(!hint.some((f) => ["unconnected-set", "plain-set"].includes(f.code)));
});
