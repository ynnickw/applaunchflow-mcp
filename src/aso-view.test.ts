import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";

const PROJECT = "00000000-0000-4000-8000-000000000001";
const row = (country: string, lang: string, keyword: string) => ({
  id: `${country}-${keyword}`,
  keyword,
  country,
  lang,
  position: 4,
});

const replies: Record<string, unknown> = {
  relevance: { rows: [{ keyword: "schlaf", difficulty: 30 }] },
  gap: {
    competitors: [{ appId: "9", name: "Rival" }],
    rows: [
      { keyword: "schlaf", position: 4 },
      { keyword: "yoga", position: null },
    ],
  },
  "listing-coverage": { published: { text: { title: "Luna" } }, reason: null },
  "release-impact": {
    releases: [
      { version: "2.0", date: "2020-03-10" },
      { version: "1.0", date: "2020-01-05" },
    ],
  },
  "store-performance": { status: "ready", days: [{ date: "2020-03-10" }] },
  "listing-update": { update: null },
};

async function withServer(
  run: (
    client: Client,
    requests: Array<{ method: string; url: URL; body: any }>,
    failing: Map<string, number>,
  ) => Promise<void>,
) {
  const requests: Array<{ method: string; url: URL; body: any }> = [];
  const failing = new Map<string, number>();
  const http = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    requests.push({
      method: req.method ?? "GET",
      url,
      body: chunks.length
        ? JSON.parse(Buffer.concat(chunks).toString("utf8"))
        : undefined,
    });
    const path = url.pathname.replace("/api/v1/intelligence/", "");
    const status = failing.get(path) ?? 200;
    res.writeHead(status, { "content-type": "application/json" });
    if (status !== 200) {
      res.end(
        JSON.stringify({ error: { code: "unavailable", message: "Not now" } }),
      );
      return;
    }
    const data =
      url.pathname === `/api/v1/projects/${PROJECT}`
        ? {
            project: {
              name: "Luna",
              metadata: {
                appName: "Luna Breath",
                appleAppId: "123",
                logoUrl: "https://example.test/icon.png",
              },
            },
          }
        : path === "keywords"
          ? {
              rows: [
                row("us", "en-US", "sleep"),
                row("de", "de-DE", "schlaf"),
                row("de", "de-DE", "atmen"),
                row("us", "en-US", "breathe"),
              ],
            }
          : (replies[path] ?? { path });
    res.end(JSON.stringify({ meta: { requestId: "test" }, data }));
  });
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
  const { port } = http.address() as AddressInfo;
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const server = createAppLaunchFlowServer({
    baseUrl: `http://127.0.0.1:${port}`,
    token: "test-token",
  });
  const client = new Client({ name: "aso-view-test", version: "1.0.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    await run(client, requests, failing);
  } finally {
    await client.close();
    await server.close();
    http.close();
  }
}

const unpack = (value: any) =>
  JSON.parse(
    gunzipSync(Buffer.from(value.payloadGzipBase64, "base64")).toString("utf8"),
  );

test("only show_aso_view draws a widget for ASO work", async () => {
  await withServer(async (client) => {
    const { tools } = await client.listTools();
    const meta = (name: string) =>
      tools.find((tool) => tool.name === name)?._meta as any;
    for (const name of [
      "get_aso_overview",
      "analyze_app_fit",
      "list_keywords",
      "update_keywords",
      "get_keyword_history",
      "research_keywords",
      "get_keyword_shortlist",
      "update_keyword_shortlist",
      "get_competitors",
      "update_competitors",
      "research_apps",
      "inspect_store_listing",
      "revise_store_listing",
      "get_aso_impact",
      "get_keyword_alerts",
      "update_keyword_alerts",
      "update_aso_group",
    ]) {
      assert.ok(
        tools.some((tool) => tool.name === name),
        name,
      );
      assert.equal(meta(name)?.ui?.resourceUri, undefined, name);
      assert.equal(meta(name)?.["openai/outputTemplate"], undefined, name);
    }
    assert.match(meta("show_aso_view").ui.resourceUri, /intelligence-view/);
    assert.deepEqual(meta("load_aso_view").ui, { visibility: ["app"] });
  });
});

test("show_aso_view shows the picked keywords and keeps the data away from the model", async () => {
  await withServer(async (client, requests, failing) => {
    const show = (args: Record<string, unknown>) =>
      client.callTool({
        name: "show_aso_view",
        arguments: { projectId: PROJECT, view: "keywords", ...args },
      }) as Promise<any>;

    const list = await show({
      title: "Keywords to target",
      keywords: ["Schlaf", "atmen", " schlaf ", "einschlafen"],
    });
    assert.equal(list.isError, undefined);
    const { data } = list.structuredContent;
    assert.equal(data.country, "de");
    assert.equal(data.keywords, 3);
    assert.deepEqual(data.withoutScores, ["einschlafen"]);
    assert.doesNotMatch(JSON.stringify(list.structuredContent), /difficulty/);
    assert.doesNotMatch(JSON.stringify(list.content), /difficulty/);
    const view = list._meta.intelligenceView;
    assert.deepEqual(view.keywords, ["schlaf", "atmen", "einschlafen"]);
    assert.equal(view.title, "Keywords to target");
    assert.equal(view.project.name, "Luna Breath");
    const [tracked, relevance, ...rest] = unpack(
      list._meta.intelligencePreload,
    ).entries;
    assert.deepEqual(
      tracked.body.rows.map((entry: any) => entry.keyword),
      ["schlaf", "atmen"],
    );
    assert.deepEqual(relevance.keywords, ["atmen", "einschlafen", "schlaf"]);
    assert.equal(relevance.query.lang, "de-DE");
    assert.deepEqual(rest, []);

    const byLanguage = await show({
      lang: "en-us",
      keywords: ["sleep", "nap"],
    });
    assert.equal(byLanguage.structuredContent.data.country, "us");
    assert.equal(byLanguage.structuredContent.data.lang, "en-US");
    const china = await show({ country: "CN", keywords: ["睡眠", "瑜伽"] });
    assert.equal(china.structuredContent.data.lang, "zh-CN");

    const compared = await show({ keywords: ["schlaf"], competitors: true });
    assert.equal(compared.structuredContent.data.competitors, 1);
    assert.match(
      compared.structuredContent.data.dashboardUrl,
      /discoverView=gaps/,
    );
    const several = await show({
      keywords: ["schlaf", "atmen"],
      competitors: true,
    });
    assert.match(
      several.structuredContent.data.dashboardUrl,
      /discoverView=gaps.*market=de%3Ade-DE/,
    );
    const gap = unpack(several._meta.intelligencePreload).entries.at(-1);
    assert.equal(gap.resource, "gap");
    assert.equal(gap.body.rows.length, 1);

    const untracked = await show({ country: "US", keywords: ["yoga", "nap"] });
    assert.equal(untracked.structuredContent.data.lang, "en-US");
    assert.match(
      untracked.structuredContent.data.dashboardUrl,
      /tab=discover&store=app_store/,
    );
    assert.ok(
      requests.every(
        ({ method, url }) =>
          method === "GET" || url.pathname.endsWith("/relevance"),
      ),
    );

    failing.set("gap", 503);
    assert.equal(
      (await show({ keywords: ["schlaf", "atmen"], competitors: true }))
        .isError,
      true,
    );
    failing.set("relevance", 503);
    assert.equal(
      (await show({ keywords: ["schlaf", "atmen"] })).isError,
      undefined,
    );
    assert.equal((await show({ keywords: ["yoga", "nap"] })).isError, true);
  });
});

test("one keyword preloads its details", async () => {
  await withServer(async (client, requests, failing) => {
    const show = (keyword: string) =>
      client.callTool({
        name: "show_aso_view",
        arguments: {
          projectId: PROJECT,
          view: "keywords",
          keywords: [keyword],
        },
      }) as Promise<any>;
    const resources = (result: any) =>
      unpack(result._meta.intelligencePreload).entries.map(
        (entry: any) => entry.resource,
      );
    const tracked = await show("schlaf");
    assert.deepEqual(resources(tracked), [
      "keywords",
      "relevance",
      "inspect",
      "keywords/history",
    ]);
    assert.equal(
      requests
        .find(({ url }) => url.pathname.endsWith("/keywords/history"))!
        .url.searchParams.get("trackedKeywordId"),
      "de-schlaf",
    );
    assert.match(tracked.structuredContent.data.dashboardUrl, /tab=explorer/);
    assert.match(
      tracked.structuredContent.data.dashboardUrl,
      /inspectKeyword=schlaf/,
    );
    assert.deepEqual(resources(await show("yoga")), [
      "keywords",
      "relevance",
      "inspect",
    ]);
    failing.set("inspect", 429);
    assert.equal((await show("schlaf")).isError, undefined);
    assert.equal((await show("yoga")).isError, true);
  });
});

test("a listing draft is compared with the published text", async () => {
  await withServer(async (client, _requests, failing) => {
    const show = (args: Record<string, unknown>) =>
      client.callTool({
        name: "show_aso_view",
        arguments: { projectId: PROJECT, view: "listing", ...args },
      }) as Promise<any>;
    const draft = { title: "Luna: Sleep", keywords: "calm,breath" };
    const shown = await show({ listing: draft });
    assert.equal(shown.structuredContent.data.comparedWithPublished, true);
    assert.deepEqual(shown._meta.intelligenceView.listing, draft);
    assert.match(shown.structuredContent.data.dashboardUrl, /tab=metadata/);
    const play = await show({ storeProvider: "google_play", listing: draft });
    assert.deepEqual(play._meta.intelligenceView.listing, {
      title: "Luna: Sleep",
    });
    failing.set("listing-coverage", 503);
    const offline = await show({ listing: draft });
    assert.equal(offline.isError, undefined);
    assert.equal(offline.structuredContent.data.comparedWithPublished, false);
    for (const args of [
      {},
      { listing: {} },
      { storeProvider: "google_play", listing: { keywords: "calm" } },
    ])
      assert.equal((await show(args)).isError, true, JSON.stringify(args));
  });
});

test("impact shows release traffic first and rank changes as the fallback", async (t) => {
  await withServer(async (client, requests, failing) => {
    const show = (args: Record<string, unknown> = {}) =>
      client.callTool({
        name: "show_aso_view",
        arguments: { projectId: PROJECT, view: "impact", ...args },
      }) as Promise<any>;
    const performance = () =>
      requests
        .filter(({ url }) => url.pathname.endsWith("/store-performance"))
        .at(-1)!.url.searchParams;

    const latest = await show();
    assert.equal(latest.structuredContent.data.shows, "release_traffic");
    assert.equal(latest.structuredContent.data.version, "2.0");
    assert.equal(latest._meta.intelligenceView.worldwide, true);
    assert.doesNotMatch(latest.structuredContent.data.dashboardUrl, /market=/);
    assert.equal(performance().get("country"), "worldwide");
    assert.equal(performance().get("end"), "2020-03-17");
    await show({ version: "1.0", country: "de" });
    assert.equal(performance().get("country"), "de");
    assert.equal(performance().get("end"), "2020-01-12");
    assert.equal((await show({ version: "9.9" })).isError, true);

    const ready = replies["store-performance"];
    const update = replies["listing-update"];
    t.after(() => {
      replies["store-performance"] = ready;
      replies["listing-update"] = update;
    });
    replies["store-performance"] = { status: "connect_account" };
    const nothing = await show();
    assert.equal(nothing.structuredContent.data.shows, "nothing");
    assert.equal(nothing.structuredContent.data.reason, "connect_account");
    replies["listing-update"] = { update: { changedAt: "2020-03-10" } };
    assert.equal((await show()).structuredContent.data.shows, "rank_changes");
    const historical = await show({ version: "1.0" });
    assert.equal(historical.structuredContent.data.shows, "nothing");
    assert.equal(historical.structuredContent.data.reason, "connect_account");
    failing.set("store-performance", 503);
    failing.set("listing-update", 503);
    assert.equal((await show()).isError, true);
  });
});

test("fields of another view are refused before any request", async () => {
  await withServer(async (client, requests) => {
    for (const args of [
      { view: "keywords" },
      { view: "keywords", keywords: ["sleep"], version: "1.0" },
      { view: "impact", keywords: ["sleep"] },
      { view: "listing", keywords: ["sleep"], listing: { title: "Luna" } },
    ])
      assert.equal(
        (
          (await client.callTool({
            name: "show_aso_view",
            arguments: { projectId: PROJECT, ...args },
          })) as any
        ).isError,
        true,
        JSON.stringify(args),
      );
    assert.equal(requests.length, 0);
  });
});

test("load_aso_view reads allowed data only and passes failures on", async () => {
  await withServer(async (client, requests, failing) => {
    const load = (args: Record<string, unknown>) =>
      client.callTool({
        name: "load_aso_view",
        arguments: { projectId: PROJECT, ...args },
      }) as Promise<any>;

    const other = "00000000-0000-4000-8000-000000000002";
    const gap = await load({
      resource: "gap",
      query: { country: "us", projectId: other },
    });
    assert.equal(requests.at(-1)!.url.searchParams.get("projectId"), PROJECT);
    assert.deepEqual(unpack(gap._meta.intelligenceResponse), {
      status: 200,
      body: replies.gap,
    });

    await load({
      resource: "relevance",
      query: { country: "us", lang: "en-US" },
      keywords: ["sleep"],
    });
    assert.equal(requests.at(-1)!.method, "POST");
    assert.deepEqual(requests.at(-1)!.body, {
      projectId: PROJECT,
      country: "us",
      lang: "en-US",
      keywords: ["sleep"],
    });

    await load({
      resource: "app",
      query: { provider: "app_store", id: "123" },
    });
    assert.equal(requests.at(-1)!.url.pathname, "/api/v1/store/lookup");

    failing.set("inspect", 429);
    const limited = await load({
      resource: "inspect",
      query: { keyword: "a" },
    });
    assert.equal(limited.isError, undefined);
    assert.equal(unpack(limited._meta.intelligenceResponse).status, 429);

    const before = requests.length;
    for (const args of [
      { resource: "keywords/changes" },
      { resource: "../projects" },
      { resource: "discover" },
      { resource: "gap", keywords: ["sleep"] },
      { resource: "relevance" },
    ]) {
      const result = await load(args).catch(() => ({ isError: true }));
      assert.equal(result.isError, true, JSON.stringify(args));
    }
    assert.equal(requests.length, before);
  });
});
