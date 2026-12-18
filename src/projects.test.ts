import assert from "node:assert/strict";
import test from "node:test";
import { toProjectSummary, toSafeProjectState } from "./tools/projects.js";

const rawProject = {
  id: "00000000-0000-4000-8000-000000000001",
  user_id: "private-user-id",
  name: "LaunchNotes Demo",
  platform: "ios",
  created_at: "2026-08-01T10:00:00.000Z",
  updated_at: "2026-08-12T10:00:00.000Z",
  metadata: {
    appName: "LaunchNotes Demo",
    category: "Productivity",
    defaultDeviceType: "phone",
    detectedLanguage: "en",
    logoPath: "private/logo.png",
    logoUrl: "https://storage.example/private-logo?token=secret",
    screenshotCache: { firstMobilePath: "private/screenshot.png" },
  },
  aso_copy: { keywords: "private keyword payload" },
};

test("project summaries contain only workflow-relevant public fields", () => {
  assert.deepEqual(toProjectSummary(rawProject), {
    id: rawProject.id,
    appName: rawProject.metadata.appName,
    name: "LaunchNotes Demo",
    platform: "ios",
    updatedAt: "2026-08-12T10:00:00.000Z",
    category: "Productivity",
    defaultDeviceType: "phone",
    detectedLanguage: "en",
  });
});

test("safe project state removes internal records and signed asset URLs", () => {
  const state = toSafeProjectState({
    project: {
      ...rawProject,
      logoUrl: "https://storage.example/logo?token=secret",
    },
    assets: {
      mobileScreenshots: ["https://storage.example/one?token=secret"],
      tabletScreenshots: [],
      desktopScreenshots: ["https://storage.example/two?token=secret"],
      logo: "https://storage.example/logo?token=secret",
      qrCodes: [{ signedUrl: "https://storage.example/qr?token=secret" }],
    },
    content: {
      screenshots: {
        type: "screenshots",
        variants: [
          {
            id: "variant-id",
            generation_id: "generation-id",
            content_type: "screenshots",
            label: "v1",
            is_active: true,
            created_at: "2026-08-01T10:00:00.000Z",
            updated_at: "2026-08-12T10:00:00.000Z",
            languages: ["en"],
            ready: true,
            config: { internal: true },
          },
        ],
        activeVariant: {
          id: "variant-id",
          generation_id: "generation-id",
          is_active: true,
          ready: true,
        },
        editUrl: "https://dashboard.applaunchflow.com/editor?id=safe",
        variantCount: 1,
        isReady: true,
        translations: [{ raw: "private layout" }],
      },
      asoCopy: { asoCopy: { keywords: "private" } },
      appIcon: { variants: [{ config: "private" }] },
    },
    progress: {
      totalItems: 4,
      completedItems: 1,
      percentage: 25,
      missingItems: ["promoVideo"],
    },
    readyItems: { "internal-generation-id": true },
  });

  assert.deepEqual(state.assets, {
    screenshotCounts: { mobile: 1, tablet: 0, desktop: 1 },
    hasLogo: true,
    qrCodeCount: 1,
  });
  assert.deepEqual(Object.keys(state.content as object), [
    "screenshots",
    "asoCopy",
    "appIcon",
  ]);

  const serialized = JSON.stringify(state);
  for (const forbidden of [
    "private-user-id",
    "token=secret",
    "logoPath",
    "screenshotCache",
    "aso_copy",
    "translations",
    "readyItems",
    "created_at",
    "content_type",
    "config",
  ]) {
    assert.equal(serialized.includes(forbidden), false, forbidden);
  }
});

test("project counts cover all stored assets, separately from the limited default thumbnails", () => {
  const counts = {
    mobile: { ios: 24, android: 15 },
    tablet: { ios: 0, android: 27 },
    desktop: { ios: 1, android: 0 },
    watch: { ios: 2, android: 0 },
  };
  const state = toSafeProjectState({
    assets: {
      mobileScreenshots: Array(24).fill("private"),
      screenshotCountsByPlatform: { ...counts, signedUrl: "private" },
    },
  });
  assert.deepEqual(state.assets, {
    screenshotCounts: { mobile: 39, tablet: 27, desktop: 1, watch: 2 },
    screenshotCountsByPlatform: counts,
    hasLogo: false,
    qrCodeCount: 0,
  });
});

test("project context preserves hub missing items, access, brand and content signals without leaking raw data", () => {
  const base = "https://dashboard.example";
  const state = toSafeProjectState({
    access: { role: "collaborator", owner: { name: "private" } },
    project: { id: "p", metadata: {
      appDescription: "Learn to breathe",
      googleFonts: ["Inter"],
      customFonts: [{ name: "Brand", path: "private" }, { name: "Brand" }],
    } },
    content: {
      website: { isPublished: false, slug: "private", activeVariant: { has_content: true, ready: false } },
      appIcon: { variants: [{ has_content: false, is_active: true }] },
    },
    progress: { missingItems: [
      { type: "appIcon", label: "App Icon", url: "/icon-composer?projectId=p", internal: "private" },
      { type: "asoCopy", label: "Store Listing", url: "https://wrong.example/private" },
      null, "promoVideo",
    ] },
  }, base);
  assert.deepEqual(state.project, { id: "p", role: "collaborator", appDescription: "Learn to breathe", fontFamilies: ["Inter", "Brand"], hubUrl: base + "/app/p" });
  const progress = state.progress as { note: string; missingItems: unknown[] };
  assert.match(progress.note, /legacy/);
  assert.deepEqual(progress.missingItems, [
    { type: "appIcon", label: "App Icon", url: base + "/icon-composer?projectId=p" },
    { type: "asoCopy", label: "Store Listing" },
    "promoVideo",
  ]);
  const content = state.content as Record<string, any>;
  assert.equal(content.website.isPublished, false);
  assert.equal(content.website.activeVariant.hasContent, true);
  assert.equal(content.website.activeVariant.ready, false);
  assert.equal(content.appIcon.variants[0].hasContent, false);
  assert.doesNotMatch(JSON.stringify(state), /private/);
});
