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
  assert.equal(result._meta.previewGallery.rows.length, 2);
  const [, b] = result._meta.previewGallery.rows;
  assert.equal(result.structuredContent.data.items.length, 2);
  assert.equal(b.image, "/9j/2Q==");
  assert.equal(b.label, "Latest draft");
  assert.equal(result.structuredContent.previewManifest.rows[1].imageIndex, 0);
  assert.ok(!JSON.stringify(result.structuredContent).includes("/9j/"));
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

test("reversed same-session inputs compare chronologically without reassigning JPEGs or revision labels", () => {
  const items = [2, 1].map((revision, imageIndex) => ({
    revision,
    imageIndex,
    sessionId: "s",
    target: { variantId: "v" },
    preview: { status: "ready", screens: [0] },
  }));
  const content = ["edited", "original"].map((data) => ({
    type: "image",
    mimeType: "image/jpeg",
    data,
  }));
  const result = galleryResult(
    "preview_design",
    { content, structuredContent: { data: { items } } },
    { projectId: "p" },
  ) as any;
  assert.deepEqual(
    result._meta.previewGallery.rows.map((r: any) => [
      r.label,
      r.image,
      r.revision,
    ]),
    [
      ["Before", "original", 1],
      ["Latest draft", "edited", 2],
    ],
  );
  assert.deepEqual(
    result.structuredContent.previewManifest.rows.map((r: any) => r.imageIndex),
    [1, 0],
  );
  assert.deepEqual(
    items.map((r) => r.revision),
    [2, 1],
  );
});

test("an unavailable latest revision never presents the older image", () => {
  const result = galleryResult("preview_design", {
    content: [{ type: "image", mimeType: "image/jpeg", data: "/9j/2Q==" }],
    structuredContent: { data: { items: [
      { sessionId: "x", revision: 2, preview: { status: "unavailable" } },
      { sessionId: "x", revision: 1, imageIndex: 0 },
    ] } },
  }) as any;
  const [row] = result._meta.previewGallery.rows;
  assert.equal(row.revision, 2);
  assert.equal(row.image, undefined);
  assert.equal(result.content.length, 1);
});

test("a fork identifies its origin even when its revision resets", () => {
  const result = galleryResult("edit_design", {
    structuredContent: { data: { revision: 1, forkedFrom: 3 } },
  }) as any;
  assert.equal(result._meta.previewGallery.rows[0].label, "Branch from revision 3");
});

test("an edit without a preview returns no gallery", () => {
  const edit = { structuredContent: { data: { revision: 3 } } };
  assert.equal(galleryResult("edit_design", edit, { preview: "none" }), edit);
  assert.equal(galleryResult("save_design", edit), edit);
});
