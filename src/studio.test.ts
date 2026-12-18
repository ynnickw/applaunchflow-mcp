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
test("all inspiration images have spatial fingerprints and visual matches exclude the seed", () => {
  for (const a of INSPIRATION.apps)
    for (const i of a.screens.keys())
      assert.equal(
        Buffer.from((index as Record<string, string>)[a.id + "/" + i], "base64")
          .length,
        96,
      );
  const appId = INSPIRATION.apps[0].id;
  const matches = searchInspiration({ similarTo: { appId } });
  assert.equal(matches.results.length, 6);
  assert.ok(
    matches.results.every(
      (r) => r.app.id !== appId && r.reason.includes("spatial"),
    ),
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
