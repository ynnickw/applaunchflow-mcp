import test from "node:test";
import assert from "node:assert/strict";
import { reviewLayout } from "./tools/design-review.js";
test("the Takeoff card regression is surfaced without changing the draft", () => {
  const card = {
    id: "card",
    screenshotId: "d",
    scale: 1.21,
    spotlightWidth: 813,
    position: { x: 794, y: 2111 },
    sourceRegion: { x: 0, y: 0, width: 1, height: 1 },
    presentation: "perspective",
    rotation: 0,
    detachedSource: { id: "custom" },
  };
  const screen = {
    screenshots: [
      { id: "d", position: { x: 570, y: 1875 }, variant3D: "handheld-example" },
    ],
    magnifiers: [card],
  };
  const checks = () =>
    reviewLayout(
      { screens: [screen], canvasWidth: 1290, canvasHeight: 2796 },
      { brand: [], status: [] },
    ).findings;
  assert.deepEqual(
    checks().filter((f) => f.severity !== "info"),
    [],
  );
  Object.assign(card, {
    position: { x: 40, y: 2111 },
    rotation: 35,
    scale: 2.5,
  });
  const original = structuredClone(screen);
  const codes = checks().map((f) => f.code);
  for (const code of [
    "clipped-magnifier",
    "offset-magnifier",
    "extra-rotation",
    "oversized-magnifier",
  ])
    assert.ok(codes.includes(code));
  assert.deepEqual(screen, original);
  screen.screenshots = [];
  assert.ok(checks().some((f) => f.code === "missing-anchor"));
});

test("a linked magnifier can be obscured and inherits perspective by default", () => {
  const card = {
    screenshotId: "d", zIndex: 1, rotation: 14, scale: 1,
    sourceRegion: { x: 0, y: 0, width: 0.5, height: 0.2 },
    position: { x: 645, y: 1200 },
  };
  const codes = (changes: object) => reviewLayout({
    screens: [{ screenshots: [{ id: "d", zIndex: 2, model3D: { rotationY: 0.3 } }],
      magnifiers: [{ ...card, ...changes }] }],
  }, { brand: [], status: [] }).findings.map(f => f.code);
  assert.ok(codes({}).includes("magnifier-behind-device"));
  assert.ok(codes({}).includes("extra-rotation"));
  assert.ok(!codes({ presentation: "flat" }).includes("extra-rotation"));
  assert.ok(!codes({ zIndex: 3 }).includes("magnifier-behind-device"));
});
