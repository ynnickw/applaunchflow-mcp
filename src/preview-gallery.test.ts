import assert from "node:assert/strict";
import test from "node:test";
import { galleryResult } from "./ui/preview-gallery.js";

test("partial comparison keeps the missing first revision and a byte-free manifest", () => {
  const result = galleryResult("preview_design", {
    content: [{ type: "image", mimeType: "image/jpeg", data: "/9j/2Q==" }],
    structuredContent: {
      data: {
        items: [
          { sessionId: "x", revision: 1, preview: { status: "unavailable" } },
          {
            sessionId: "x",
            revision: 2,
            preview: { status: "ready", screens: [2] },
            imageIndex: 0,
          },
        ],
      },
    },
  }) as any;
  const [a, b] = result._meta.previewGallery.rows;
  assert.equal(a.label, "Before");
  assert.equal(a.image, undefined);
  assert.equal(b.image, "/9j/2Q==");
  assert.equal(b.label, "After");
  assert.equal(result.structuredContent.previewManifest.rows[1].imageIndex, 0);
  assert.ok(!JSON.stringify(result.structuredContent).includes("/9j/"));
});
test("older draft comparisons retain a native sheet and expose individual rows only to the widget", () => {
  const content = [{ type: "image", mimeType: "image/jpeg", data: "sheet" }];
  const result = galleryResult("compare_screenshot_designs", {
    content,
    _meta: {
      comparisonRows: [
        { sessionId: "x", revision: 1, image: "first" },
        { sessionId: "y", revision: 2, image: "second" },
      ],
    },
  }) as any;
  assert.equal(result.content, content);
  assert.equal(result._meta.comparisonRows, undefined);
  assert.deepEqual(
    result._meta.previewGallery.rows.map((r: any) => [r.label, r.image]),
    [
      ["A", "first"],
      ["B", "second"],
    ],
  );
});
test("resuming a pending edit exposes only preview identifiers, never operations", () => {
  const result = galleryResult(
    "edit_design",
    {
      structuredContent: {
        data: { revision: 2, preview: { status: "pending", previewId: "p" } },
      },
    },
    { projectId: "x", operations: [{ text: "private copy" }] },
  ) as any;
  const row = result._meta.previewGallery.rows[0];
  assert.equal(row.projectId, "x");
  assert.equal(row.previewId, "p");
  assert.ok(!JSON.stringify(result).includes("private copy"));
});
