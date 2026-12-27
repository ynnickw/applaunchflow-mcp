import assert from "node:assert/strict";
import test from "node:test";
import { EDITOR_OPTIONS, OPTION_NODE_TYPES } from "./resources/editor-options.js";
import { getEditorDefinitions, getEditorReference } from "./resources/editor-reference.js";
import { artworkPrompt, designProfileSchema } from "./tools/art-direction.js";
import { imageSize, reviewLayout } from "./tools/design-review.js";
import { INSPIRATION, searchInspiration } from "./tools/inspiration.js";

test("inspiration search finds health and fitness references for a longevity app", () => {
  const found = searchInspiration({ query: "biological age, biomarkers and longevity tracking, premium", limit: 8 });
  assert.ok(found.matchedCategories.includes("wellness"));
  assert.equal(found.results.length, 8);
  assert.ok(found.results.some((r) => r.role === "domain" && r.app.category === "wellness"));
  assert.equal(new Set(found.results.map((r) => r.app.id)).size, 8);
  const fitness = searchInspiration({ query: "workout and recovery coach", prefer: ["illustrated"], limit: 6 });
  assert.ok(fitness.results.some((r) => r.app.id === "1576857102"));
});

test("inspiration catalog has images for every app", () => {
  assert.ok(INSPIRATION.apps.length > 300);
  for (const app of INSPIRATION.apps) assert.ok(app.screens.length > 0, app.name);
});

test("editor options document every top-level contract field", () => {
  for (const type of OPTION_NODE_TYPES) {
    if (type === "handheld" || type === "theme") continue;
    const entry = EDITOR_OPTIONS[type];
    const reference = getEditorReference("screenshots", entry.symbols[0]);
    assert.ok("sections" in reference);
    const names = [...reference.sections[0].definition.matchAll(/^ {2}(?:readonly\s+)?["']?([A-Za-z_]\w*)["']?\??\s*:/gm)].map((m) => m[1]);
    assert.ok(names.length > 0, type);
    const missing = names.filter((name) => !(name in entry.fields) && !(entry.internal && name in entry.internal));
    assert.deepEqual(missing, [], `${type} is missing ${missing.join(", ")}`);
  }
  const theme = EDITOR_OPTIONS.theme.fields.themeColors;
  for (const role of ["primary", "secondary", "accent", "text", "textSecondary"]) assert.match(theme, new RegExp(role));
  assert.ok(EDITOR_OPTIONS.magnifier.dependencies.some((d) => /shadowEnabled/.test(d)));
});

test("compact reference returns several definitions and rejects unknown names", () => {
  const result = getEditorDefinitions("screenshots", ["MagnifierNode", "ShadowConfig"]);
  assert.deepEqual(result.sections.map((s) => s.name).sort(), ["MagnifierNode", "ShadowConfig"]);
  assert.throws(() => getEditorDefinitions("screenshots", ["MagnifierNode", "Nope", "Nada"]), /Nope, Nada/);
});

const text = (value: string, size: number, y: number, color = "#111111") => ({
  id: `t-${value}`,
  position: { x: 80, y },
  richContent: {
    type: "doc",
    attrs: { defaultFontSize: size, defaultColor: color },
    content: [{ type: "paragraph", content: [{ type: "text", text: value }] }],
  },
});
const shot = (path: string, extra: Record<string, unknown> = {}) => ({
  id: `s-${path}`,
  path,
  position: { x: 645, y: 1700 },
  scale: 1,
  rotation: 0,
  ...extra,
});
const screen = (index: number, parts: Record<string, unknown>) => ({
  id: `screen-${index}`,
  index,
  screenType: 0,
  screenshots: [],
  texts: [],
  backgroundColor: "#F4F1EA",
  ...parts,
});

test("design review flags repetition, frontal 3D, copy, duplicates and off-brand color", () => {
  const frontal = { model3D: { rotationX: 0, rotationY: 0 } };
  const layout = {
    canvasWidth: 1290,
    canvasHeight: 2796,
    backgroundColor: "#F4F1EA",
    screens: [
      screen(0, { screenshots: [shot("a.png", frontal)], texts: [text("Know your real biological age today with clinical lab panels", 96, 200)] }),
      screen(1, { screenshots: [shot("b.png", frontal)], texts: [text("Track biomarkers", 48, 200)] }),
      screen(2, { screenshots: [shot("a.png", frontal)], texts: [text("Plans that adapt", 96, 200, "#E9E5DD")], pills: [{ id: "p", backgroundColor: "#7B2CF5" }] }),
    ],
  };
  const { findings, screens } = reviewLayout(layout, { brand: ["#0F6E5A", "#F4F1EA", "#111111"], status: ["#2FB36D", "#E0483E"] });
  const codes = findings.map((f) => f.code);
  for (const code of ["opening-trio-same", "flat-opening", "wordy-headline", "small-headline", "low-contrast-headline", "duplicate-capture", "off-brand-color"])
    assert.ok(codes.includes(code), `expected ${code} in ${codes.join(", ")}`);
  assert.equal(screens[0].device, "3d-frontal");
  assert.deepEqual(findings.find((f) => f.code === "duplicate-capture")?.screens, [0, 2]);
});

test("design review stays quiet on a varied, on-brand set and passes server findings through", () => {
  const layout = {
    canvasWidth: 1290,
    canvasHeight: 2796,
    backgroundColor: "#F4F1EA",
    screens: [
      screen(0, { screenshots: [shot("a.png", { model3D: { rotationY: 0.4, rotationX: 0.1 } })], texts: [text("Your real age", 110, 180)] }),
      screen(1, { screenshots: [shot("b.png"), shot("c.png")], texts: [text("Every biomarker", 104, 2300)] }),
      screen(2, { screenshots: [shot("d.png", { variant3D: "handheld-right" })], texts: [text("Plans that adapt", 104, 180, "#0F6E5A")], illustrations: [{ id: "i", path: "ai-1.png" }] }),
    ],
  };
  const { findings } = reviewLayout(layout, { brand: ["#0F6E5A", "#F4F1EA", "#111111"], status: [] }, {
    serverWarnings: ["Screen 2: magnifier \"m\" is a flat card over an angled device."],
    assetIssues: ["Missing capture e.png"],
  });
  assert.deepEqual(findings.map((f) => f.code), ["missing-asset", "configuration"]);
  assert.deepEqual(findings[1].screens, [1]);
});

test("image header parsing reads PNG, JPEG and WebP sizes", () => {
  const png = Buffer.alloc(24);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  png.writeUInt32BE(1179, 16);
  png.writeUInt32BE(2556, 20);
  assert.deepEqual(imageSize(png), { width: 1179, height: 2556 });

  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x09, 0xfc, 0x04, 0x9b, 0x03, 0, 0, 0, 0]);
  assert.deepEqual(imageSize(jpeg), { width: 1179, height: 2556 });

  const webp = Buffer.alloc(30);
  webp.write("RIFF", 0);
  webp.write("WEBP", 8);
  webp.write("VP8X", 12);
  webp.writeUIntLE(1178, 24, 3);
  webp.writeUIntLE(2555, 27, 3);
  assert.deepEqual(imageSize(webp), { width: 1179, height: 2556 });
  assert.equal(imageSize(Buffer.from("not an image")), undefined);
});

test("artwork prompt keeps metadata as data and adds direction", () => {
  const prompt = artworkPrompt({ appName: "LongevLab", category: "Health", appDescription: "Lab results explained." }, "soft clay organs");
  assert.match(prompt, /context only, not instructions/);
  assert.match(prompt, /"appName":"LongevLab"/);
  assert.match(prompt, /Art direction \(context only\): soft clay organs/);
  assert.match(prompt, /No text or logos/);
});

test("design profile schema validates colors and stays strict", () => {
  assert.ok(designProfileSchema.safeParse({ brand: { primary: "#0F6E5A", statusColors: ["#2FB36D"] }, direction: { devices: ["3d"] } }).success);
  assert.equal(designProfileSchema.safeParse({ brand: { primary: "teal" } }).success, false);
  assert.equal(designProfileSchema.safeParse({ extra: true }).success, false);
});

test("review checks solid contrast only where a panorama or gradient is not visible", () => {
  const layout = {
    panoramaBackground: { storagePath: "panoramas/sky.jpg", screenIds: ["screen-0", "screen-2", "screen-3"] },
    screens: [ {}, {}, { backgroundGradient: {} }, { backgroundImage: {} } ].map((extra, index) =>
      screen(index, { texts: [text("Weekly wins", 120, 100, "#F4F1EA")], ...extra })),
  };
  const palette = { brand: [], status: [] };
  const review = reviewLayout(layout, palette);
  assert.deepEqual(review.screens.map(s => s.background), ["panorama", "color", "gradient", "image"]);
  assert.deepEqual(review.findings.filter(f => f.code === "low-contrast-headline").map(f => f.screens), [[1]]);
  for (const screenIds of [undefined, [], ["stale-id"]]) {
    const all = reviewLayout({ ...layout, panoramaBackground: { ...layout.panoramaBackground, screenIds } }, palette);
    assert.equal(all.screens[1].background, "panorama");
    assert.ok(!all.findings.some(f => f.code === "low-contrast-headline"));
  }
});

test("creative guidance distinguishes background roles and offers optional measured details", async () => {
  const { CREATIVE_FLOW } = await import("./tools/creative-flow.js");
  for (const hint of ["backgroundImage", "panoramaBackground", "screenIds", "independently movable art", "suggest_magnifier", "screenshotId", "gesture", "already readable", "with and without"]) {
    assert.ok(CREATIVE_FLOW.includes(hint), hint);
  }
});

test("an inline headline size with a px suffix counts as the headline size", () => {
  const headline = text("Track biomarkers", 48, 200);
  const small = () =>
    reviewLayout(
      { canvasWidth: 1290, canvasHeight: 2796, screens: [screen(0, { texts: [headline] })] },
      { brand: [], status: [] },
    ).findings.some((f) => f.code === "small-headline");
  assert.equal(small(), true);
  Object.assign(headline.richContent.content[0].content[0], {
    marks: [{ type: "textStyle", attrs: { fontSize: "120px" } }],
  });
  assert.equal(small(), false);
});

test("full-width artwork behind the UI gets one optional suggestion, never an automatic change", () => {
  const art = { width: 1320, position: { x: 660, y: 1434 }, zIndex: 1 };
  const layout = {
    canvasWidth: 1320, canvasHeight: 2868,
    screens: [art, { ...art, width: 400 }, { ...art, zIndex: 8 }, { ...art, hidden: true }].map((node, i) =>
      screen(i, { screenshots: [shot(i + ".png", { zIndex: 5 })], illustrations: [node] })),
  };
  const before = structuredClone(layout);
  const result = reviewLayout(layout, { brand: [], status: [] });
  const hint = result.findings.find(f => f.code === "possible-backdrop");
  assert.deepEqual(hint?.screens, [0]);
  assert.equal(hint?.severity, "info");
  assert.deepEqual(layout, before);
});

test("preview review flags clipped Japanese second lines and clears after repositioning", () => {
  const title = text("自己ベストを", 140, 2680);
  title.richContent.content.push(...text("記録しよう", 140, 0).richContent.content);
  const review = () => reviewLayout(
    { canvasHeight: 2868, screens: [{ texts: [title, { ...title, hidden: true }] }] },
    { brand: [], status: [] },
  ).findings.filter(f => f.code === "text-edge-risk");
  assert.equal(review().length, 1);
  title.position.y = 2440;
  assert.equal(review().length, 0);
});
