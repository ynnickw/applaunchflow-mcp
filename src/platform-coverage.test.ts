import assert from "node:assert/strict";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { Client } from "@modelcontextprotocol/client";
import { AppLaunchFlowApiError } from "./client/api.js";
import { connectTestClient } from "./test-client.js";
import { mediaDurationSeconds } from "./media-duration.js";
import { buildCapabilities } from "./tools/capabilities.js";
import { selectTrackedKeywordIds } from "./tools/intelligence.js";
import { limitRecovery } from "./tools/limit-recovery.js";
import {
  dashboardUrl,
  parseAppStoreId,
  toSafeProjectState,
} from "./tools/projects.js";
import { mergeStoreListing } from "./tools/store-listing.js";
import { fail } from "./tools/utils.js";
import { TOOL_ANNOTATIONS } from "./tool-metadata.js";

const BASE = "https://dashboard.applaunchflow.com";
const PROJECT = "00000000-0000-4000-8000-000000000001";
const VARIANT = "00000000-0000-4000-8000-0000000000a1";
const EMPTY_VARIANT = "00000000-0000-4000-8000-0000000000a2";

function apiError(status: number, body: unknown) {
  const error = new AppLaunchFlowApiError("rejected", status, body);
  error.baseUrl = BASE;
  return error;
}

test("ASO access failures distinguish disabled projects from temporary outages", () => {
  for (const [code, status, retryable] of [
    ["intelligence_disabled", 403, false],
    ["intelligence_unavailable", 503, true],
  ] as const) {
    const recovery = limitRecovery(apiError(status, { error: { code } }));
    assert.equal(recovery?.kind, "aso_access");
    assert.equal(recovery?.retryable, retryable);
    assert.equal(recovery?.upgradeUrl, undefined);
  }
});

test("plan and quota rejections carry non-retryable recovery with an upgrade URL", () => {
  const cases: Array<[number, unknown, string]> = [
    [403, { code: "VARIANT_LIMIT_REACHED", error: "Variant limit reached" }, "variant_limit"],
    [403, { code: "variant_limit_reached", detail: "Variant limit reached for your plan" }, "variant_limit"],
    [403, { code: "project_limit_reached", detail: "Project limit reached" }, "project_limit"],
    [402, { code: "keyword_limit", detail: "keyword_limit" }, "keyword_limit"],
    [402, { code: "request_rejected", detail: "keyword_limit" }, "keyword_limit"],
    [402, { code: "competitor_limit", detail: "competitor_limit" }, "competitor_limit"],
    [403, { code: "plan_limit_reached", detail: "Translation limit reached for your plan" }, "translation_limit"],
    [403, { code: "request_rejected", detail: "Translation feature requires a subscription" }, "translation_limit"],
    [402, { code: "api_export_quota_exhausted", detail: "Monthly allowance used" }, "api_export_quota"],
    [403, { code: "api_pro_required", detail: "Pro required" }, "api_plan_required"],
    [403, { code: "plan_limit_reached", detail: "Illustration limit reached" }, "plan_limit"],
  ];
  for (const [status, body, kind] of cases) {
    const recovery = limitRecovery(apiError(status, body));
    assert.equal(recovery?.kind, kind, JSON.stringify(body));
    assert.equal(recovery?.retryable, false);
    assert.equal(recovery?.upgradeUrl, `${BASE}/`);
  }

  for (const body of [
    { code: "VARIANT_CAP_REACHED", error: "Variant limit reached (30 saved variants per content type)", requiresUpgrade: false },
    { code: "variant_cap_reached", detail: "Variant limit reached (30 saved variants per content type)" },
  ]) {
    const recovery = limitRecovery(apiError(403, body));
    assert.equal(recovery?.kind, "variant_limit");
    assert.equal(recovery?.retryable, false);
    assert.equal(recovery?.upgradeUrl, undefined);
    assert.match(recovery?.guidance ?? "", /30-variant paid cap/);
    assert.match(recovery?.guidance ?? "", /Do not suggest upgrading/);
  }

  const rate = apiError(429, { code: "rate_limited", detail: "Slow down" });
  rate.retryAfter = 12;
  assert.deepEqual(
    { ...limitRecovery(rate), guidance: undefined },
    { kind: "rate_limit", retryable: true, retryAfterSeconds: 12, guidance: undefined },
  );
  const daily = apiError(429, {
    code: "preview_daily_limit",
    detail: "Daily server preview limit reached.",
  });
  assert.doesNotMatch(fail(daily).content[0].text, /a minute|short time/);
  daily.retryAfter = 53400;
  const before = Date.now();
  const limit = limitRecovery(daily)!;
  assert.equal(limit.retryAfterSeconds, 53400);
  assert.ok(Date.parse(limit.retryAt!) >= before + 53400000);
  assert.match(fail(daily).content[0].text, /share the server allowance/);
  assert.ok(fail(daily).content[0].text.includes("Retry after "));
  assert.equal(limitRecovery(apiError(422, { code: "validation_error" })), null);
  assert.equal(limitRecovery(apiError(403, { code: "forbidden" })), null);
  assert.equal(limitRecovery(new Error("plain")), null);

  const result = fail(
    apiError(402, { code: "keyword_limit", detail: "keyword_limit" }),
  );
  const error = (result.structuredContent as { error: Record<string, any> }).error;
  assert.equal(error.recovery.kind, "keyword_limit");
  assert.match(result.content[0].text, /Retrying the same call will fail again/);
  assert.match(result.content[0].text, /update_keywords/);
});

test("project state exposes linked store ids and absolute dashboard URLs", () => {
  assert.equal(
    dashboardUrl("/editor?projectId=p&variantId=v", BASE),
    `${BASE}/editor?projectId=p&variantId=v`,
  );
  assert.equal(dashboardUrl("//evil.example/x", BASE), undefined);
  assert.equal(dashboardUrl("https://evil.example/x", BASE), undefined);
  assert.equal(dashboardUrl("http://evil.example/x", BASE), undefined);

  const state = toSafeProjectState(
    {
      project: {
        id: PROJECT,
        name: "Luna",
        metadata: { appleAppId: "123456789", googlePlayPackageName: "com.luna" },
      },
      content: {
        screenshots: { type: "screenshots", variants: [], editUrl: `/editor?projectId=${PROJECT}` },
        asoCopy: { type: "asoCopy", variants: [], editUrl: `/asocopy?projectId=${PROJECT}` },
      },
    },
    BASE,
  ) as { project: Record<string, unknown>; content: Record<string, any> };
  assert.equal(state.project.appleAppId, "123456789");
  assert.equal(state.project.googlePlayPackageName, "com.luna");
  assert.equal(state.project.primaryStoreProvider, "app_store");
  assert.equal(state.project.hubUrl, `${BASE}/app/${PROJECT}`);
  assert.equal(state.content.screenshots.editUrl, `${BASE}/editor?projectId=${PROJECT}`);
  assert.equal(state.content.asoCopy.editUrl, `${BASE}/asocopy?projectId=${PROJECT}`);

  const play = toSafeProjectState({
    project: { id: PROJECT, metadata: { googlePlayPackageName: "com.luna" } },
  }) as { project: Record<string, unknown> };
  assert.equal(play.project.primaryStoreProvider, "google_play");

  assert.equal(parseAppStoreId("284882215"), "284882215");
  assert.equal(
    parseAppStoreId("https://apps.apple.com/us/app/facebook/id284882215?mt=8"),
    "284882215",
  );
  assert.equal(parseAppStoreId("https://example.com/id284882215"), undefined);
  assert.equal(parseAppStoreId("facebook"), undefined);
});

test("keyword removal resolves text to tracked rows and reports unknown input", () => {
  const tracked = [
    { id: "a", storeProvider: "app_store", keyword: "photo editor", country: "us", lang: "en-US" },
    { id: "b", storeProvider: "app_store", keyword: "photo editor", country: "de", lang: "de-DE" },
    { id: "c", storeProvider: "google_play", keyword: "photo editor", country: "us", lang: "en-US" },
    { id: "d", storeProvider: "app_store", keyword: "collage", country: "us", lang: "en-US" },
  ] as const;
  const rows = tracked.map((row) => ({ ...row }));
  const bilingual = [...rows, { ...rows[0], lang: "es-US", id: "es" }];
  assert.deepEqual(
    selectTrackedKeywordIds(bilingual, { keywords: ["photo editor"], trackedKeywordIds: ["a"], lang: "es-us" }),
    { ids: ["es"], missing: ["a"] },
  );
  assert.deepEqual(
    selectTrackedKeywordIds(bilingual, { keywords: ["photo editor"], markets: [{ country: "US", lang: "es-US" }] }).ids,
    ["es"],
  );
  assert.deepEqual(
    selectTrackedKeywordIds(rows, { keywords: [" Photo  Editor "] }).ids.sort(),
    ["a", "b", "c"],
  );
  assert.deepEqual(
    selectTrackedKeywordIds(rows, {
      keywords: ["photo editor"],
      storeProvider: "app_store",
      countries: ["DE"],
    }).ids,
    ["b"],
  );
  assert.deepEqual(
    selectTrackedKeywordIds(rows, { keywords: ["nope"], trackedKeywordIds: ["d", "zzz"] }),
    { ids: ["d"], missing: ["zzz", "nope"] },
  );
});

test("store listing edits merge onto the saved copy", () => {
  const current = {
    promotionalText: "Old promo",
    fullDescription: "Long text",
    insights: { promotionalText: { explanation: "x" } },
    translations: {
      de: { promotionalText: "Alt", fullDescription: "Lang", whatsNew: "Neu" },
      fr: { promotionalText: "Ancien" },
    },
  };
  const { asoCopy, confirmedWhatsNewLanguages } = mergeStoreListing(
    current,
    { promotionalText: "New promo" },
    { de: { whatsNew: "Fehler behoben" } },
  );
  assert.equal(asoCopy.promotionalText, "New promo");
  assert.equal(asoCopy.fullDescription, "Long text");
  assert.deepEqual(asoCopy.insights, current.insights);
  assert.deepEqual(asoCopy.translations.de, {
    promotionalText: "Alt",
    fullDescription: "Lang",
    whatsNew: "Fehler behoben",
  });
  assert.deepEqual(asoCopy.translations.fr, current.translations.fr);
  assert.deepEqual(confirmedWhatsNewLanguages, ["de"]);
  assert.throws(
    () => mergeStoreListing(current, undefined, { ja: { promotionalText: "x" } }),
    /translate_store_listing/,
  );
});

test("capabilities only list registered tools and give per-project dashboard links", () => {
  const caps = buildCapabilities(
    BASE,
    PROJECT,
    new Set(Object.keys(TOOL_ANNOTATIONS)),
  );
  const registered = new Set(Object.keys(TOOL_ANNOTATIONS));
  for (const area of caps.areas)
    for (const tool of area.tools) assert.ok(registered.has(tool), tool);
  const promo = caps.areas.find((area) => area.id === "promoVideo")!;
  assert.ok(promo.tools.includes("update_promo_video"));
  assert.equal(promo.editorUrl, `${BASE}/promovideo?projectId=${PROJECT}`);
  assert.ok(caps.areas.find(a=>a.id==="websitePages")?.tools.includes("publish_website"));
  assert.ok(!caps.notAvailableViaMcp.some(entry=>entry.feature==="Website builder"));
  const byFeature = Object.fromEntries(
    caps.notAvailableViaMcp.map((entry) => [entry.feature, entry.dashboardUrl]),
  );
  assert.equal(byFeature["Store connections"], BASE+"/app/"+PROJECT+"?section=connections");
  assert.deepEqual(caps.areas.find(area=>area.id==="stores")?.tools, ["inspect_store","prepare_store_change","apply_store_change"]);
  assert.equal(byFeature["Billing and plans"], `${BASE}/`);
  for (const feature of [
    "App icon (Icon Composer)",

    "Export history",
    "Collaborators",
  ])
    assert.ok(byFeature[feature]?.startsWith(BASE), feature);

  const noProject = buildCapabilities(BASE, undefined, new Set(["get_layout"]));
  assert.ok(noProject.notAvailableViaMcp.every((entry) => entry.dashboardUrl === `${BASE}/`));
  assert.deepEqual(
    noProject.areas.find((area) => area.id === "screenshots")!.tools,
    ["get_layout"],
  );
});

function mp4(version: 0 | 1, timescale: number, duration: number) {
  const ftyp = Buffer.alloc(16);
  ftyp.writeUInt32BE(16, 0);
  ftyp.write("ftypisom", 4, "latin1");
  const body = Buffer.alloc(version === 1 ? 32 : 20);
  body.writeUInt8(version, 0);
  if (version === 1) {
    body.writeUInt32BE(timescale, 20);
    body.writeBigUInt64BE(BigInt(duration), 24);
  } else {
    body.writeUInt32BE(timescale, 12);
    body.writeUInt32BE(duration, 16);
  }
  const mvhd = Buffer.concat([Buffer.alloc(8), body]);
  mvhd.writeUInt32BE(mvhd.length, 0);
  mvhd.write("mvhd", 4, "latin1");
  const moov = Buffer.concat([Buffer.alloc(8), mvhd]);
  moov.writeUInt32BE(moov.length, 0);
  moov.write("moov", 4, "latin1");
  return Buffer.concat([ftyp, moov]);
}

function wav(seconds: number, byteRate = 88200) {
  const dataBytes = Math.round(seconds * byteRate);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "latin1");
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write("WAVE", 8, "latin1");
  header.write("fmt ", 12, "latin1");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(44100, 24);
  header.writeUInt32LE(byteRate, 28);
  header.write("data", 36, "latin1");
  header.writeUInt32LE(dataBytes, 40);
  return Buffer.concat([header, Buffer.alloc(dataBytes)]);
}

function mp3(frames: number) {
  const frame = Buffer.alloc(417);
  frame.writeUInt32BE(0xfffb9000, 0);
  return Buffer.concat(Array.from({ length: frames }, () => frame));
}

test("upload durations are read from MP4/MOV, WAV and MP3 headers", () => {
  assert.equal(mediaDurationSeconds(mp4(0, 600, 2100), "video/mp4"), 3.5);
  assert.equal(mediaDurationSeconds(mp4(1, 44100, 264600), "audio/mp4"), 6);
  assert.equal(mediaDurationSeconds(wav(4.2), "audio/wav"), 4.2);
  assert.equal(mediaDurationSeconds(mp3(100), "audio/mpeg"), 2.612);
  assert.equal(mediaDurationSeconds(Buffer.from("OggS...."), "audio/ogg"), undefined);
  assert.equal(mediaDurationSeconds(Buffer.alloc(3), "video/mp4"), undefined);
  assert.equal(mediaDurationSeconds(Buffer.from("garbage data here!"), "audio/mpeg"), undefined);
});

type Recorded = { method: string; path: string; query: URLSearchParams; body: any };

async function withDashboard(
  routes: (request: Recorded) => { status?: number; body: unknown } | undefined,
  run: (client: Client, calls: Recorded[], base: string) => Promise<void>,
) {
  const calls: Recorded[] = [];
  const api = createServer(async (request: IncomingMessage, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const url = new URL(request.url ?? "/", "http://local");
    const recorded: Recorded = {
      method: request.method ?? "GET",
      path: url.pathname,
      query: url.searchParams,
      body: chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : undefined,
    };
    calls.push(recorded);
    const result = routes(recorded);
    if (!result) {
      response.writeHead(404, { "content-type": "application/json" });
      response.end(JSON.stringify({ code: "not_found", detail: "no route" }));
      return;
    }
    const status = result.status ?? 200;
    response.writeHead(status, {
      "content-type": status >= 400 ? "application/problem+json" : "application/json",
    });
    response.end(
      JSON.stringify(status >= 400 ? result.body : { data: result.body, meta: { requestId: "r" } }),
    );
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  const { client, close } = await connectTestClient({ baseUrl: base, token: "t" });
  try {
    await run(client, calls, base);
  } finally {
    await close();
    await new Promise<void>((resolve) => api.close(() => resolve()));
  }
}

function data(result: any) {
  return result.structuredContent?.data;
}

const variantList = {
  variants: [
    { id: VARIANT, label: "v1", is_active: false, has_content: true },
    { id: EMPTY_VARIANT, label: "v2", is_active: false, has_content: false },
  ],
  activeVariant: null,
};

test("variant tools: empty creation, guarded activation, confirmed deletion, duplicate URL", async () => {
  await withDashboard(
    ({ method, path }) => {
      if (method === "GET" && path === "/api/v1/variants") return { body: variantList };
      if (method === "POST" && path === "/api/v1/variants")
        return { body: { variant: { id: EMPTY_VARIANT, is_active: false } } };
      if (method === "PATCH" && path === `/api/v1/variants/${VARIANT}`)
        return { body: { variant: { id: VARIANT, is_active: true } } };
      if (method === "DELETE" && path === `/api/v1/variants/${VARIANT}`)
        return { body: { deletedVariantId: VARIANT, promotedVariant: null } };
      if (method === "POST" && path === `/api/v1/variants/${VARIANT}/duplicate`)
        return {
          body: {
            variant: { id: "00000000-0000-4000-8000-0000000000a3", generation_id: PROJECT, content_type: "promoVideo" },
          },
        };
      return undefined;
    },
    async (client, calls, base) => {
      const refused = await client.callTool({
        name: "create_variant",
        arguments: { generationId: PROJECT, contentType: "screenshots", setActive: true },
      });
      assert.equal(refused.isError, true);
      assert.equal(calls.length, 0, "no variant is created when setActive is requested");

      const created = await client.callTool({
        name: "create_variant",
        arguments: { projectId: PROJECT, contentType: "screenshots" },
      });
      assert.equal(created.isError, undefined);
      assert.equal(data(created).empty, true);
      assert.deepEqual(calls.at(-1)!.body, { generationId: PROJECT, contentType: "screenshots" });

      const empty = await client.callTool({
        name: "set_active_variant",
        arguments: { projectId: PROJECT, contentType: "screenshots", variantId: EMPTY_VARIANT },
      });
      assert.equal(empty.isError, true);
      assert.ok(!calls.some((call) => call.method === "PATCH"));

      const activated = await client.callTool({
        name: "set_active_variant",
        arguments: { projectId: PROJECT, contentType: "screenshots", variantId: VARIANT },
      });
      assert.equal(activated.isError, undefined);
      assert.deepEqual(calls.at(-1)!.body, { isActive: true });
      assert.equal(
        data(activated).editorUrl,
        `${base}/editor?projectId=${PROJECT}&variantId=${VARIANT}&device=phone`,
      );

      const unconfirmed = await client.callTool({
        name: "delete_variant",
        arguments: { projectId: PROJECT, contentType: "screenshots", variantId: VARIANT },
      });
      assert.equal(unconfirmed.isError, true);
      assert.ok(!calls.some((call) => call.method === "DELETE"));
      const deleted = await client.callTool({
        name: "delete_variant",
        arguments: { projectId: PROJECT, contentType: "screenshots", variantId: VARIANT, confirm: true },
      });
      assert.equal(deleted.isError, undefined);
      assert.equal(calls.at(-1)!.method, "DELETE");

      const foreign = await client.callTool({
        name: "delete_variant",
        arguments: {
          projectId: PROJECT,
          contentType: "screenshots",
          variantId: "00000000-0000-4000-8000-0000000000ff",
          confirm: true,
        },
      });
      assert.equal(foreign.isError, true);

      const duplicated = await client.callTool({
        name: "duplicate_variant",
        arguments: { variantId: VARIANT },
      });
      assert.equal(
        data(duplicated).editorUrl,
        `${base}/promovideo?projectId=${PROJECT}&variantId=00000000-0000-4000-8000-0000000000a3`,
      );
    },
  );
});

test("ASO keyword and competitor tools update atomically and remove by keyword text", async () => {
  await withDashboard(
    ({ method, path }) => {
      if (method === "GET" && path === `/api/v1/projects/${PROJECT}`)
        return {
          body: {
            project: {
              id: PROJECT,
              metadata: { primaryStoreProvider: "app_store", appleAppId: "12345" },
            },
          },
        };
      if (method === "POST" && path === "/api/v1/intelligence/keywords/changes")
        return { body: { ok: true, trackedCount: 2 } };
      if (method === "GET" && path === "/api/v1/intelligence/keywords")
        return {
          body: {
            rows: [],
            limit: 10,
            summary: {},
            trackedKeywords: [
              { id: "00000000-0000-4000-8000-00000000000b", storeProvider: "app_store", keyword: "sleep", country: "us", lang: "en-US" },
              { id: "00000000-0000-4000-8000-00000000000c", storeProvider: "app_store", keyword: "sleep", country: "de", lang: "de-DE" },
            ],
          },
        };
      if (method === "GET" && path === "/api/v1/intelligence/competitors")
        return { body: { competitors: [{ appId: "111" }, { appId: "222" }], limit: 5, storeProvider: "app_store" } };
      if (method === "PUT" && path === "/api/v1/intelligence/competitors")
        return { body: { competitors: [], limit: 5, storeProvider: "app_store" } };
      return undefined;
    },
    async (client, calls) => {
      const added = await client.callTool({
        name: "update_keywords",
        arguments: { projectId: PROJECT, addKeywords: ["sleep", "rain"] },
      });
      assert.equal(added.isError, undefined);
      assert.equal(data(added).requestedTrackingCount, 2);
      assert.equal(data(added).addedCount, undefined);
      const post = calls.find((call) => call.method === "POST")!;
      assert.equal(post.path, "/api/v1/intelligence/keywords/changes");
      assert.deepEqual(post.body.keywords, ["sleep", "rain"]);
      assert.deepEqual(post.body.targets, [{ storeProvider: "app_store" }]);
      assert.deepEqual(post.body.countries, [{ country: "us", lang: "en-US" }]);

      const removed = await client.callTool({
        name: "update_keywords",
        arguments: { projectId: PROJECT, removeKeywords: ["Sleep"] },
      });
      assert.equal(removed.isError, undefined);
      assert.deepEqual(calls.at(-1)!.body.removeIds, [
        "00000000-0000-4000-8000-00000000000b",
        "00000000-0000-4000-8000-00000000000c",
      ]);

      const before = calls.length;
      const unknown = await client.callTool({
        name: "update_keywords",
        arguments: { projectId: PROJECT, removeKeywords: ["sleep", "nope"] },
      });
      assert.equal(unknown.isError, true);
      assert.ok(!calls.slice(before).some((call) => call.method === "POST"));

      await client.callTool({
        name: "update_competitors",
        arguments: { projectId: PROJECT, action: "add", appIds: ["333", "111"] },
      });
      assert.deepEqual(calls.at(-1)!.body, {
        projectId: PROJECT,
        appIds: ["111", "222", "333"],
        storeProvider: "app_store",
      });
      await client.callTool({
        name: "update_competitors",
        arguments: { projectId: PROJECT, action: "remove", appIds: ["111"] },
      });
      assert.deepEqual(calls.at(-1)!.body.appIds, ["222"]);
    },
  );
});

test("plan-limit failures from the dashboard reach the agent with recovery guidance", async () => {
  await withDashboard(
    ({ method, path }) =>
      method === "POST" && path === "/api/v1/variants"
        ? { status: 403, body: { code: "variant_limit_reached", detail: "Variant limit reached for your plan" } }
        : undefined,
    async (client, _calls, base) => {
      const result: any = await client.callTool({
        name: "create_variant",
        arguments: { generationId: PROJECT, contentType: "promoVideo" },
      });
      assert.equal(result.isError, true);
      assert.equal(result.structuredContent.error.recovery.kind, "variant_limit");
      assert.equal(result.structuredContent.error.recovery.upgradeUrl, `${base}/`);
      assert.match(result.content[0].text, /delete_variant/);
    },
  );
});

test("a paid variant cap reaches the agent without an upgrade suggestion", async () => {
  await withDashboard(
    ({ method, path }) =>
      method === "POST" && path === "/api/v1/variants"
        ? { status: 403, body: { code: "variant_cap_reached", detail: "Variant limit reached (30 saved variants per content type)" } }
        : undefined,
    async (client) => {
      const result: any = await client.callTool({
        name: "create_variant",
        arguments: { generationId: PROJECT, contentType: "promoVideo" },
      });
      assert.equal(result.isError, true);
      assert.equal(result.structuredContent.error.recovery.kind, "variant_limit");
      assert.equal(result.structuredContent.error.recovery.retryable, false);
      assert.equal(result.structuredContent.error.recovery.upgradeUrl, undefined);
      assert.match(result.content[0].text, /30-variant paid cap/);
    },
  );
});

test("create_project imports an App Store app and links it", async () => {
  await withDashboard(
    ({ method, path }) => {
      if (method === "GET" && path === "/api/v1/itunes/lookup")
        return {
          body: {
            results: [
              {
                storeAppId: "284882215",
                name: "Luna Breath",
                category: "Health & Fitness",
                description: "Breathe.",
                iconUrl: "https://is1-ssl.mzstatic.com/icon.png",
                storeUrl: "https://apps.apple.com/app/id284882215",
              },
            ],
          },
        };
      if (method === "POST" && path === "/api/v1/projects")
        return { body: { project: { id: PROJECT, name: "Luna Breath", metadata: { appleAppId: "284882215" } } } };
      return undefined;
    },
    async (client, calls, base) => {
      const result = await client.callTool({
        name: "create_project",
        arguments: { appStore: "https://apps.apple.com/de/app/luna/id284882215", country: "DE" },
      });
      assert.equal(result.isError, undefined);
      assert.equal(calls[0].query.get("id"), "284882215");
      assert.equal(calls[0].query.get("country"), "de");
      const metadata = calls[1].body.metadata;
      assert.equal(calls[1].body.name, "Luna Breath");
      assert.equal(metadata.appleAppId, "284882215");
      assert.equal(metadata.primaryStoreProvider, "app_store");
      assert.equal(metadata.category, "Health & Fitness");
      assert.equal(metadata.logoUrl, "https://is1-ssl.mzstatic.com/icon.png");
      assert.equal(data(result).project.hubUrl, `${base}/app/${PROJECT}`);

      const missing = await client.callTool({ name: "create_project", arguments: {} });
      assert.equal(missing.isError, true);
    },
  );
});

test("generationId tools accept projectId and reject conflicting ids", async () => {
  await withDashboard(
    ({ method, path }) =>
      method === "GET" && path === "/api/v1/variants" ? { body: variantList } : undefined,
    async (client, calls) => {
      const viaAlias = await client.callTool({
        name: "list_variants",
        arguments: { projectId: PROJECT, contentType: "screenshots" },
      });
      assert.equal(viaAlias.isError, undefined);
      assert.equal(calls.at(-1)!.query.get("generationId"), PROJECT);

      const conflicting = await client.callTool({
        name: "list_variants",
        arguments: {
          projectId: PROJECT,
          generationId: "00000000-0000-4000-8000-000000000002",
          contentType: "screenshots",
        },
      });
      assert.equal(conflicting.isError, true);
      const neither = await client.callTool({
        name: "list_variants",
        arguments: { contentType: "screenshots" },
      });
      assert.equal(neither.isError, true);
    },
  );
});

test("update_store_listing merges partial edits and saves the full copy", async () => {
  let saved: any = {
    promotionalText: "Old",
    shortDescription: "Sub",
    fullDescription: "Full",
    keywords: "a,b",
    insights: { keep: true },
    category: "Health",
    subcategory: "Fitness",
    translations: { de: { promotionalText: "Alt" } },
  };
  await withDashboard(
    ({ method, path, body }) => {
      if (path !== "/api/v1/aso/copy") return undefined;
      if (method === "GET") return { body: { asoCopy: saved } };
      if (method === "PUT") {
        saved = body.asoCopy;
        return { body: { success: true } };
      }
      return undefined;
    },
    async (client, calls) => {
      const result = await client.callTool({
        name: "update_store_listing",
        arguments: {
          projectId: PROJECT,
          fields: { promotionalText: "New" },
          translations: { de: { whatsNew: "Neu" } },
        },
      });
      assert.equal(result.isError, undefined);
      const put = calls.find((call) => call.method === "PUT")!;
      assert.equal(put.body.generationId, PROJECT);
      assert.deepEqual(put.body.confirmedWhatsNewLanguages, ["de"]);
      assert.equal(put.body.asoCopy.promotionalText, "New");
      assert.deepEqual(put.body.asoCopy.insights, { keep: true });
      assert.deepEqual(put.body.asoCopy.translations.de, { promotionalText: "Alt", whatsNew: "Neu" });

      const tooLong = await client.callTool({
        name: "update_store_listing",
        arguments: { projectId: PROJECT, fields: { promotionalText: "x".repeat(171) } },
      });
      assert.equal(tooLong.isError, true);
    },
  );
});

test("update_store_listing merges again when the listing changed during the call", async () => {
  let saved: any = { promotionalText: "Old", keywords: "a" };
  let revision = 1;
  await withDashboard(
    ({ method, path, body }) => {
      if (path !== "/api/v1/aso/copy") return undefined;
      if (method === "GET")
        return { body: { asoCopy: saved, updatedAt: `r${revision}` } };
      if (revision === 1) {
        saved = { ...saved, keywords: "edited elsewhere" };
        revision = 2;
      }
      if (body.expectedUpdatedAt !== `r${revision}`)
        return { status: 409, body: { detail: "This draft changed." } };
      saved = body.asoCopy;
      return { body: { success: true } };
    },
    async (client) => {
      const result = await client.callTool({
        name: "update_store_listing",
        arguments: { projectId: PROJECT, fields: { promotionalText: "New" } },
      });
      assert.equal(result.isError, undefined);
      assert.deepEqual(saved, { promotionalText: "New", keywords: "edited elsewhere" });
    },
  );
});

test("update_store_listing holds App Store subtitles to 30 characters", async () => {
  let platform = "ios";
  let asoCopy: any = { shortDescription: "Sub", translations: { de: {} } };
  await withDashboard(
    ({ method, path }) => {
      if (path === `/api/v1/projects/${PROJECT}`) return { body: { project: { platform } } };
      if (path === "/api/v1/aso/copy")
        return { body: method === "GET" ? { asoCopy } : { success: true } };
      return undefined;
    },
    async (client, calls) => {
      const long = { shortDescription: "x".repeat(60) };
      const update = (edit: Record<string, unknown>) =>
        client.callTool({
          name: "update_store_listing",
          arguments: { projectId: PROJECT, ...edit },
        });
      for (const edit of [{ fields: long }, { translations: { de: long } }]) {
        const result = await update(edit);
        assert.equal(result.isError, true);
        assert.match(JSON.stringify(result.content), /30 characters/);
      }
      assert.ok(calls.every((call) => call.method === "GET"));

      asoCopy = { ...asoCopy, targetStore: "google_play" };
      assert.equal((await update({ fields: long })).isError, undefined);
      asoCopy = { ...asoCopy, targetStore: undefined };
      platform = "android";
      assert.equal((await update({ fields: long })).isError, undefined);
    },
  );
});

test("usage distinguishes plan eligibility from quota and directs rejected exports to the exact dashboard variant", async () => {
  for (const [pro, unlimited, remaining, eligible] of [
    [false, false, 5, false],
    [true, false, 0, false],
    [true, false, 1, true],
    [true, true, null, true],
  ] as const) {
    await withDashboard(
      ({ path }) => {
        if (path === "/api/v1/account/usage")
          return { body: { pro, unlimited, remaining, used: 0, limit: 5 } };
        if (path === "/api/v1/renders")
          return { status: pro ? 402 : 403, body: {
            code: pro ? "api_export_quota_exhausted" : "api_pro_required",
            detail: "Cannot export",
          } };
      },
      async (client, _calls, base) => {
        const usage = data(await client.callTool({ name: "get_plan_usage", arguments: {} })).apiExports;
        assert.equal(usage.eligible, eligible);
        assert.equal(usage.remaining, pro ? remaining : 0);
        if (eligible) return;
        assert.match(usage.note, /dashboard/i);
        const result = await client.callTool({
          name: "render_screenshots",
          arguments: { projectId: PROJECT, variantId: VARIANT, formats: ["android.phone"], languages: ["en"], idempotencyKey: "dashboard-export" },
        });
        assert.equal(result.isError, true);
        const recovery = (result.structuredContent as any).error.recovery;
        assert.equal(recovery.retryable, false);
        assert.equal(recovery.dashboardUrl, base + "/editor?projectId=" + PROJECT + "&variantId=" + VARIANT);
        assert.match(JSON.stringify(result.content), /dashboard/i);
        assert.ok(JSON.stringify(result.content).includes(recovery.dashboardUrl));
      },
    );
  }
});

test("project artwork rejects generation and polling before any dashboard request", async () => {
  await withDashboard(
    () => undefined,
    async (client, calls) => {
      for (const legacy of [{ generate: true }, { direction: "blue" }, { generationJobId: VARIANT }]) {
        const result = await client.callTool({
          name: "get_project_artwork",
          arguments: { projectId: PROJECT, ...legacy },
        });
        assert.equal(result.isError, true);
      }
      assert.equal(calls.length, 0);
    },
  );
});

test("usage marks keyword and competitor limits that could not be loaded", async () => {
  await withDashboard(
    ({ path }) => {
      if (path === "/api/v1/account/usage")
        return { body: { pro: true, unlimited: true, remaining: null, used: 0, limit: 5 } };
      if (path.startsWith("/api/v1/keywords")) return { status: 500, body: { error: "unavailable" } };
    },
    async (client) => {
      const usage = data(await client.callTool({ name: "get_plan_usage", arguments: { projectId: PROJECT } }));
      assert.equal(usage.apiExports.eligible, true);
      assert.deepEqual(usage.keywords, { unavailable: true });
      assert.deepEqual(usage.competitors, { unavailable: true });
    },
  );
});

test("icon variant labels are scoped to the project and change without activation", async () => {
  await withDashboard(
    ({ method, path, query, body }) => {
      if (method === "GET" && path === "/api/v1/variants" && query.get("generationId") === PROJECT && query.get("contentType") === "appIcon")
        return { body: variantList };
      if (method === "PATCH" && path === `/api/v1/variants/${VARIANT}`)
        return { body: { variant: { id: VARIANT, ...body } } };
    },
    async (client, calls, base) => {
      const rename = (variantId: string, label: string) => client.callTool({
        name: "rename_variant", arguments: { projectId: PROJECT, contentType: "appIcon", variantId, label },
      });
      assert.equal((await rename(PROJECT, "Invalid target")).isError, true);
      assert.equal((await rename(VARIANT, "v1")).isError, undefined);
      assert.ok(calls.every((call) => call.method === "GET"));
      const result = data(await rename(VARIANT, "  Winter  "));
      assert.equal(result.editorUrl, `${base}/icon-composer?projectId=${PROJECT}&variantId=${VARIANT}`);
      assert.equal(result.variant.label, "Winter");
      assert.deepEqual(calls.filter((call) => call.method === "PATCH").map((call) => call.body), [{ label: "Winter" }]);
    },
  );
});

test("saved artwork stays readable without generation, including when packs are disabled", async () => {
  let saved = false;
  await withDashboard(
    ({ method, path }) => {
      if (method === "GET" && path === `/api/v1/projects/${PROJECT}/screenshot-illustrations`)
        return { body: { enabled: false, pack: saved ? {
          urls: ["https://example.com/a.png"], layerPaths: ["illustrations/a.png"],
          scenery: {
            panoramas: [{ url: `https://example.com/screenshots/${PROJECT}/illustrations/ai-scenery-a-panorama-1.webp?token=secret` }],
            highlights: [{ url: `https://example.com/screenshots/${PROJECT}/_asset-previews/image.webp?alf_source=illustrations%2Fai-scenery-b-highlight-1.webp&token=secret` }],
          },
        } : null } };
    },
    async (client, calls) => {
      const read = async () => data(await client.callTool({
        name: "get_project_artwork", arguments: { projectId: PROJECT, includeImages: false },
      }));
      assert.equal((await read()).pack, null);
      saved = true;
      const result = await read();
      assert.deepEqual(result.assets.map((item: any) => [item.kind, item.composeArtwork]), [
        ["picture", "illustrations/a.png"],
        ["background", "illustrations/ai-scenery-a-panorama-1.webp"],
        ["object", "illustrations/ai-scenery-b-highlight-1.webp"],
      ]);
      assert.doesNotMatch(JSON.stringify(result), /token=secret/);
      assert.deepEqual(calls.map(call => call.method), ["GET", "GET"]);
    },
  );
});

test("recover screenshot jobs without dispatch and require confirmation to cancel a queued job", async () => {
  await withDashboard(
    ({ method, path }) => {
      if (method === "GET" && path === "/api/v1/renders")
        return { body: { items: [{ id: VARIANT, projectId: PROJECT, status: "queued" }], nextCursor: "next" } };
      if (method === "POST" && path === `/api/v1/renders/${VARIANT}/cancel`)
        return { body: { id: VARIANT, status: "cancelled" } };
    },
    async (client, calls) => {
      const args = { projectId: PROJECT, limit: 10, cursor: "cursor+/=" };
      const page = data(await client.callTool({ name: "list_release_renders", arguments: args }));
      assert.equal(page.items[0].id, VARIANT);
      assert.equal(page.nextCursor, "next");
      assert.deepEqual(Object.fromEntries(calls[0].query), { ...args, limit: "10" });
      const cancel = (confirm: boolean) => client.callTool({
        name: "cancel_release_render", arguments: { renderId: VARIANT, idempotencyKey: "cancel-exact-job", confirm },
      });
      assert.equal((await cancel(false)).isError, true);
      assert.equal(calls.length, 1);
      assert.equal(data(await cancel(true)).status, "cancelled");
      assert.deepEqual(calls.map((call) => call.path), ["/api/v1/renders", `/api/v1/renders/${VARIANT}/cancel`]);
    },
  );
});

test("Play translation keeps the target store and combines bounded sequential batches", async () => {
  const languages = ["bg", "et", "lt", "lv", "sr", "fa", "sw", "zh-HK"];
  await withDashboard(
    ({ path, body }) => {
      if (path !== "/api/v1/aso/translate") return undefined;
      assert.equal(body.targetStore, "google_play");
      return {
        body: {
          results: body.targetLanguages.map((language: string) => ({
            language,
            success: true,
          })),
        },
      };
    },
    async (client, calls) => {
      const result = await client.callTool({
        name: "translate_store_listing",
        arguments: {
          projectId: PROJECT,
          variantId: VARIANT,
          targetLanguages: languages,
          targetStore: "google_play",
        },
      });
      assert.deepEqual(
        data(result).results.map((r: { language: string }) => r.language),
        languages,
      );
      assert.deepEqual(
        calls.map((c) => c.body.targetLanguages.length),
        [5, 3],
      );
    },
  );
});

test("translate_store_listing names failed languages and why a later batch stopped", async () => {
  let failing: string[] = [];
  let calls = 0;
  await withDashboard(
    ({ path, body }) => {
      if (path !== "/api/v1/aso/translate") return undefined;
      if (++calls === 3)
        return {
          status: 403,
          body: { detail: "Translation limit reached for your plan", code: "plan_limit_reached" },
        };
      return {
        body: {
          results: body.targetLanguages.map((language: string) =>
            failing.includes(language)
              ? { language, success: false, error: "Model unavailable" }
              : { language, success: true },
          ),
        },
      };
    },
    async (client) => {
      const translate = (targetLanguages: string[]) =>
        client.callTool({
          name: "translate_store_listing",
          arguments: { projectId: PROJECT, targetLanguages },
        });
      failing = ["fr"];
      const some = await translate(["de", "fr"]);
      assert.equal(some.isError, undefined);
      assert.match(JSON.stringify(some.content), /except: fr \(Model unavailable\)/);

      const stopped = await translate(["bg", "et", "lt", "lv", "sr", "fa"]);
      assert.equal(stopped.isError, undefined);
      assert.deepEqual(data(stopped).unconfirmed, ["fa"]);
      assert.equal(data(stopped).error.recovery.kind, "translation_limit");
      assert.match(JSON.stringify(stopped.content), /Translation limit reached/);

      const all = await translate(["fr"]);
      assert.equal(all.isError, true);
      assert.match(JSON.stringify(all.content), /Model unavailable/);
    },
  );
});

test("store listing generation preserves the brief, language and competitor store", async () => {
  await withDashboard(
    ({ path }) =>
      path === "/api/v1/aso/copy"
        ? { body: { variantId: VARIANT } }
        : undefined,
    async (client, calls) => {
      const generate = (targetLanguage: string) =>
        client.callTool({
          name: "generate_store_listing",
          arguments: {
            projectId: PROJECT,
            targetLanguage,
            creativeBrief: "  Emphasize privacy  ",
            targetStore: "google_play",
            competitorAppIds: ["com.example.trains", "123456789"],
          },
        });
      assert.equal((await generate("invalid language")).isError, true);
      assert.equal(calls.length, 0);
      assert.equal(data(await generate("pt-BR")).variantId, VARIANT);
      assert.deepEqual(calls[0].body, {
        generationId: PROJECT,
        creativeBrief: "Emphasize privacy",
        targetLanguage: "pt-BR",
        targetStore: "google_play",
        competitorStoreProvider: "google_play",
        competitorTargets: [
          { appId: "com.example.trains", storeProvider: "google_play" },
          { appId: "123456789", storeProvider: "app_store" },
        ],
      });
    },
  );
});

test("promo video rejects invalid selections before starting generation", async () => {
  await withDashboard(
    () => undefined,
    async (client, calls) => {
      for (const input of [
        { selectedScreenshotIndices: [50] },
        { selectedScreenshotIndices: [1, 1] },
        { selectedScreenshotPaths: ["mobile/a.png", "mobile/a.png"] },
        { selectedScreenshotPaths: ["../a.png"] },
        {
          selectedScreenshotPaths: ["mobile/a.png"],
          selectedScreenshotIndices: [1],
        },
        { message: "x".repeat(4001) },
      ]) {
        const result = await client.callTool({
          name: "generate_promo_video",
          arguments: { projectId: PROJECT, ...input },
        });
        assert.equal(result.isError, true);
      }
      assert.equal(calls.length, 0);
    },
  );
});
