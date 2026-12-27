import { createHash } from "node:crypto";
import examples from "./resources/device-examples.json" with { type: "json" };
import { deviceExample } from "./tools/inspiration-ranking.js";
import test from "node:test";
import assert from "node:assert/strict";
import { AppLaunchFlowClient } from "./client/api.js";
import { region, fit, putDraft, readDraft } from "./tools/studio.js";
import { INSPIRATION, searchInspiration } from "./tools/inspiration.js";
import index from "./resources/visual-index.json" with { type: "json" };
import { designProfileSchema } from "./tools/art-direction.js";

test("draft revisions preserve originals, support branching and isolate projects and credentials", () => {
  const client = new AppLaunchFlowClient({
    baseUrl: "https://example.com",
    token: "alice",
  });
  const layout = {
    screens: [{ index: 0 }],
    template: "default",
    platform: "ios" as const,
    backgroundColor: "#fff",
    canvasWidth: 1290,
    canvasHeight: 2796,
  };
  const first = putDraft(client, "a", layout);
  layout.screens[0].index = 1;
  const second = putDraft(client, "a", layout, first);
  assert.equal(readDraft(client, "a", first).screens[0].index, 0);
  assert.equal(readDraft(client, "a", second).screens[0].index, 1);
  assert.throws(() => putDraft(client, "a", layout, first));
  assert.throws(() => readDraft(client, "b", first));
  assert.throws(() =>
    readDraft(
      new AppLaunchFlowClient({ baseUrl: "https://example.com", token: "bob" }),
      "a",
      first,
    ),
  );
  assert.notEqual(putDraft(client, "a", layout).draftId, first.draftId);
});
test("pixel crop is normalized, out-of-bounds areas rejected and handheld pivot preserved", () => {
  const crop = { x: 10, y: 40, width: 50, height: 80 };
  assert.deepEqual(region(crop, 100, 200), {
    x: 0.1,
    y: 0.2,
    width: 0.5,
    height: 0.4,
  });
  assert.throws(() => region(crop, 50, 200));
  assert.deepEqual(
    fit(crop, { x: 0, y: 0, width: 100, height: 160 }, { x: 20, y: 100 }, 1),
    { position: { x: 20, y: 120 }, scale: 2 },
  );
});
test("the visual index covers this catalog at screen and product level", () => {
  assert.equal(index.version, INSPIRATION.version);
  const check = (vectors: Record<string, string>, key: string, size: number) =>
    assert.equal(Buffer.from(vectors[key], "base64").length, size);
  for (const a of INSPIRATION.apps) {
    check(index.titles, a.id, 512);
    check(index.products, a.id, 512);
    for (const i of a.screens.keys()) {
      check(index.images, a.id + "/" + i, 512);
      check(index.layouts, a.id + "/" + i, 128);
    }
  }
});
test("design and purpose can be explored independently", () => {
  const appId = INSPIRATION.apps[0].id;
  const matches = searchInspiration({ similarTo: { appId, screen: 0 } });
  assert.equal(matches.results.length, 3);
  assert.ok(
    matches.results.every(
      (r) =>
        r.app.id !== appId &&
        r.matchedScreen !== undefined &&
        r.app.screens[r.matchedScreen],
    ),
  );
  const purpose = (screen: number) =>
    searchInspiration({ similarTo: { appId, mode: "purpose", screen } })
      .results;
  assert.deepEqual(purpose(0), purpose(1));
  assert.ok(purpose(0).every((r) => r.matchedScreen === undefined));
  const design = searchInspiration({
    similarTo: { appId, mode: "design" },
    excludeAppIds: [matches.results[0].app.id],
  });
  assert.ok(
    design.results.every(
      (r) =>
        r.reason.includes("ordered set") &&
        r.matchedScreen === undefined &&
        r.app.id !== matches.results[0].app.id,
    ),
  );
  assert.throws(
    () => searchInspiration({ similarTo: { appId, screen: 999 } }),
    /No indexed image/,
  );
});
test("art direction accepts a reference asset but never an external URL", () => {
  const artwork = {
    style: "screen print",
    referenceAsset: "illustrations/duo.png",
  };
  assert.ok(designProfileSchema.safeParse({ artwork }).success);
  assert.ok(
    !designProfileSchema.safeParse({
      artwork: { ...artwork, referenceAsset: "https://example.com/a.png" },
    }).success,
  );
});

test("reviewed device examples stay bound to the reviewed image and surface first", () => {
  for (const [key, example] of Object.entries(examples)) {
    const [id, screen] = key.split("/");
    const path = INSPIRATION.apps.find((a) => a.id === id)!.screens[
      Number(screen)
    ];
    assert.equal(
      createHash("sha256").update(path).digest("hex").slice(0, 16),
      example.hash,
      key,
    );
  }
  for (const query of ["3d", "handheld", "tilted"]) {
    const hits = searchInspiration({ query, limit: 5 }).results;
    assert.equal(hits.length, 5);
    assert.ok(
      hits.every(
        (r) => deviceExample(r.app.id + "/" + r.matchedScreen) === query,
      ),
      query,
    );
  }
});
test("product terms retrieve specific use cases in English and German", () => {
  for (const [query, pattern] of [
    ["Krafttraining", /gym|workout|strength/i],
    ["Schlaftracker", /sleep/i],
    ["running", /run/i],
  ] as const) {
    const hits = searchInspiration({ query, limit: 3 });
    assert.ok(hits.matchedIntents.length);
    assert.equal(hits.results.length, 3);
    assert.ok(
      hits.results.every((r) => pattern.test(r.app.name)),
      query,
    );
  }
});
test("every search proposes three distinct dashboard templates to start from", () => {
  const ids = new Set(INSPIRATION.templates.map((t) => t.id));
  for (const input of [
    { query: "social fitness workout tracking, playful, illustrated" },
    { query: "budget and savings, clean" },
    { similarTo: { appId: INSPIRATION.apps[0].id } },
    { prefer: ["dark-mode"] },
  ]) {
    const { results, startingTemplates } = searchInspiration(input);
    assert.equal(startingTemplates.length, 3, JSON.stringify(input));
    assert.equal(new Set(startingTemplates.map((t) => t.templateId)).size, 3);
    assert.ok(startingTemplates.every((t) => ids.has(t.templateId) && t.lesson && t.why));
    const closest = new Set(results.map((r) => r.app.templateId));
    assert.ok(startingTemplates.some((t) => closest.has(t.templateId)), "led by the matched sets' templates");
  }
});
test("the creative flow names the whole toolbox from the live catalog", async () => {
  const { CREATIVE_FLOW } = await import("./tools/creative-flow.js");
  for (const part of ["reference, not a rule", "Pixel 11 Pro", "iPhone Duo", "Apple Watch 46 mm", "100 calibrated hand poses", "37 Android", "laurel award", "milestone", "Google Play badges", "182 vector elements", "31 curated illustrations", "chat bubbles", "play button"])
    assert.ok(CREATIVE_FLOW.includes(part), part);
});
