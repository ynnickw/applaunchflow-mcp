import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test, { type TestContext } from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createHttpServer } from "./http.js";
import { createAppLaunchFlowServer } from "./index.js";
import { releaseComparison } from "./tools/aso-view.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const trackedKeywordId = "00000000-0000-4000-8000-0000000000b1";
type Row = Record<string, any>;
type Reply = (path: string, query: URLSearchParams, body: Row) => unknown;

async function connect(t: TestContext, reply: Reply) {
  const calls: { path: string; query: URLSearchParams; body: Row }[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL, init?: RequestInit) => {
      const url = new URL(input);
      const path = url.pathname
        .replace("/api/v1/intelligence/", "")
        .replace("/api/v1/", "");
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      calls.push({ path, query: url.searchParams, body });
      const result = reply(path, url.searchParams, body);
      if (result instanceof Response) return result;
      return Response.json({ data: result ?? {}, meta: { requestId: "test" } });
    },
  );
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://fixture.invalid", token: "fixture" },
    { hosted: true },
  );
  const client = new Client({ name: "aso-live-data", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  t.after(async () => {
    await client.close();
    await server.close();
  });
  const call = async (name: string, args: Row) => {
    const result = (await client.callTool({
      name,
      arguments: { projectId, ...args },
    })) as Row;
    return {
      error: result.isError ? String(result.content[0].text) : undefined,
      data: result.structuredContent.data as Row,
    };
  };
  return { call, calls };
}

const market = { storeProvider: "app_store", country: "us", lang: "en-US" };
const row = (keyword: string, extra: Row = {}) => ({
  ...market,
  id: trackedKeywordId,
  keyword,
  position: null,
  rankStatus: "not_ranked",
  traffic: 40,
  ...extra,
});

test("list_keywords waits for uncached ranks and says when some are left", async (t) => {
  const left = [5, 2, 0];
  let reads = 0;
  const { call, calls } = await connect(t, (path) => {
    if (path !== "keywords") return {};
    const pending = left[Math.min(reads++, left.length - 1)];
    return {
      rows: Array.from({ length: 6 }, (_, i) =>
        row("term " + i, i < pending ? { rankStatus: "pending" } : {}),
      ),
    };
  });
  const complete = await call("list_keywords", { country: "us" });
  assert.equal(calls.length, 3);
  assert.equal(complete.data.pendingRanks, undefined);
  assert.equal(complete.data.rows[0].popularity, 40);
  assert.equal("traffic" in complete.data.rows[0], false);
  assert.equal(complete.data.rows[0].rank, null);

  left.splice(0, left.length, 4, 4, 4);
  reads = 0;
  calls.length = 0;
  const stuck = await call("list_keywords", { country: "us" });
  assert.equal(calls.length, 2);
  assert.equal(stuck.data.pendingRanks, 4);
  assert.match(stuck.data.note, /still loading/);
});

test("list_keywords scores relevance only when it is asked for", async (t) => {
  const { call, calls } = await connect(t, (path) =>
    path === "relevance"
      ? {
          rows: [
            { keyword: "couple widget", relevance: 91 },
            { keyword: "radio", relevance: 12 },
          ],
        }
      : { rows: [row("radio"), row("Couple Widget")] },
  );
  await call("list_keywords", { country: "us" });
  assert.deepEqual(
    calls.map(({ path }) => path),
    ["keywords"],
  );
  const fit = await call("list_keywords", { country: "us", minRelevance: 50 });
  assert.deepEqual(
    fit.data.rows.map(({ keyword, relevance }: Row) => [keyword, relevance]),
    [["Couple Widget", 91]],
  );
  const everywhere = await call("list_keywords", { sort: "relevance" });
  assert.match(everywhere.error!, /Add country/);
});

test("missing relevance is explained instead of looking like no matches", async (t) => {
  const { call } = await connect(t, () => ({
    ...market,
    covered: true,
    candidates: [
      { keyword: "couple app", action: "research", relevance: null },
      { keyword: "love app", action: "research", relevance: null },
    ],
  }));
  for (const args of [{}, { segment: "quick_win" }, { minRelevance: 60 }]) {
    const { data } = await call("research_keywords", {
      mode: "discover",
      ...args,
    });
    assert.match(data.note, /relevance is not available/i);
  }
});

test("insights use the same 0 to 100 relevance scale as other tools", async (t) => {
  const { call } = await connect(t, () => ({
    state: "ready",
    result: { keywords: [{ keyword: "couple app", relevance: 0.934 }] },
  }));
  const { data } = await call("get_aso_overview", { view: "insights" });
  assert.equal(data.rows[0].relevance, 93);
});

test("update_keywords refuses countries without rank data before saving", async (t) => {
  const { call, calls } = await connect(t, (path) =>
    path === "setup/options"
      ? { coveredByStore: { app_store: ["us", "gb"], google_play: ["us"] } }
      : { ok: true, trackedCount: 1 },
  );
  const args = { addKeywords: ["couple app"], storeProvider: "app_store" };
  const refused = await call("update_keywords", { ...args, country: "uk" });
  assert.match(refused.error!, /Use gb instead of uk/);
  assert.equal(
    calls.some(({ path }) => path === "keywords/changes"),
    false,
  );
  const saved = await call("update_keywords", { ...args, country: "gb" });
  assert.equal(saved.error, undefined);
});

test("market defaults are filled in where the server needs them", async (t) => {
  const { call, calls } = await connect(t, () => ({ versions: [] }));
  await call("inspect_store_listing", { view: "history" });
  assert.equal(calls.at(-1)!.query.get("lang"), "en-US");
  await call("inspect_store_listing", { view: "coverage", country: "DE" });
  assert.equal(calls.at(-1)!.query.get("lang"), "de-DE");
  await call("analyze_app_fit", { country: "de" });
  assert.equal(calls.at(-1)!.body.lang, "de-DE");
  await call("research_keywords", { mode: "relevance", keywords: ["a b"] });
  assert.equal(calls.at(-1)!.body.country, "us");
  await call("research_apps", { view: "rising", phrases: "couple", days: 7 });
  assert.equal(calls.at(-1)!.query.get("days"), "7");
  await call("update_keyword_shortlist", {
    action: "save",
    country: "us",
    keyword: "couple app",
  });
  assert.deepEqual(
    [
      calls.at(-1)!.body.entry.storeProvider,
      calls.at(-1)!.body.entry.lang,
    ],
    ["app_store", "en-US"],
  );
});

test("large research answers stay small unless full detail is requested", async (t) => {
  const icon = "https://example.test/" + "i".repeat(150);
  const app = (n: number) => ({ appId: String(n), rank: n, iconUrl: icon });
  const { call } = await connect(t, (path) => {
    if (path === "charts")
      return { apps: Array.from({ length: 100 }, (_, i) => app(i + 1)) };
    if (path === "keywords/history")
      return {
        points: [],
        ranking: Array.from({ length: 200 }, (_, i) => app(i + 1)),
      };
    if (path === "ratings")
      return {
        apps: [
          {
            appId: "1",
            readings: [
              { day: "2026-12-01", count: 10, rating: 4.5, version: "1.0" },
              { day: "2026-12-05", count: null, rating: null, version: null },
              { day: "2026-12-06", count: 12, rating: 4.5, version: "1.0" },
              { day: "2026-12-10", count: 25, rating: 4.7, version: "1.1" },
            ],
          },
        ],
      };
    return {
      suggestions: Array.from({ length: 20 }, (_, i) => ({
        app: { storeAppId: String(i), name: "App " + i, screenshots: [icon] },
        rankedKeywords: 3,
        overlap: {
          keywords: [
            { phrase: "b", rank: 9 },
            { phrase: "a", rank: 1 },
          ],
        },
      })),
    };
  });
  const charts = await call("research_apps", { view: "charts" });
  assert.equal(charts.data.apps.length, 20);
  assert.equal(charts.data.nextOffset, 20);
  assert.equal("iconUrl" in charts.data.apps[0], false);
  const full = await call("research_apps", { view: "charts", detail: "full" });
  assert.equal(full.data.apps[0].iconUrl, icon);

  const history = await call("get_keyword_history", { trackedKeywordId });
  assert.equal(history.data.ranking.length, 10);
  assert.equal(history.data.rankingTotal, 200);

  const suggested = await call("get_competitors", { view: "suggested" });
  assert.equal(suggested.data.suggestions.length, 10);
  assert.equal(suggested.data.suggestions[0].topKeywords[0].phrase, "a");

  const ratings = await call("get_competitors", { view: "ratings" });
  assert.equal(ratings.data.apps[0].newRatings, 15);
  assert.deepEqual(ratings.data.apps[0].versions, [
    { day: "2026-12-10", version: "1.1" },
  ]);
});

test("get_store_listing names translations and returns only the requested ones", async (t) => {
  const { call } = await connect(t, () => ({
    asoCopy: {
      keywords: "love",
      insights: { long: "text" },
      translations: {
        de: { appName: "Closer", insights: { long: "text" } },
        fr: { appName: "Closer FR" },
      },
    },
  }));
  const listing = await call("get_store_listing", {});
  assert.deepEqual(listing.data.translatedLanguages, ["de", "fr"]);
  assert.equal(listing.data.asoCopy.translations, undefined);
  assert.equal(listing.data.asoCopy.insights, undefined);
  const german = await call("get_store_listing", { languages: ["de"] });
  assert.deepEqual(german.data.asoCopy.translations, {
    de: { appName: "Closer" },
  });
  const missing = await call("get_store_listing", { languages: ["it"] });
  assert.match(missing.error!, /Available: de, fr/);
});

test("an unknown release names the known versions", async (t) => {
  const { call } = await connect(t, (path, query) =>
    query.get("version")
      ? Response.json({ detail: "Release unavailable" }, { status: 404 })
      : { releases: [{ version: "1.2.7" }, { version: "1.2.6" }] },
  );
  const result = await call("get_aso_impact", {
    storeProvider: "app_store",
    version: "9.9",
  });
  assert.match(result.error!, /Known versions: 1\.2\.7, 1\.2\.6/);
});

test("release comparison needs all seven reported days", () => {
  const days = Array.from({ length: 13 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 11, 9 + i)).toISOString().slice(0, 10),
    downloads: 2,
  }));
  const result = releaseComparison(days, "2026-12-16");
  assert.deepEqual(result.metrics, [
    {
      metric: "downloads",
      before: { total: 14, reportedDays: 7 },
      after: { total: null, reportedDays: 5 },
    },
  ]);
  assert.match(result.note!, /seven reported days/);
});

test("OAuth metadata offers only optional scopes the dashboard supports", async (t) => {
  const before = process.env.APPLAUNCHFLOW_BASE_URL;
  t.after(() => {
    if (before === undefined) delete process.env.APPLAUNCHFLOW_BASE_URL;
    else process.env.APPLAUNCHFLOW_BASE_URL = before;
  });
  for (const extra of [[], ["stores:write"]]) {
    const dashboard = createServer((_, response) => {
      response.setHeader("content-type", "application/json");
      response.end(
        JSON.stringify({ scopes_supported: ["stores:read", ...extra] }),
      );
    });
    const mcp = createHttpServer();
    for (const server of [dashboard, mcp])
      await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    process.env.APPLAUNCHFLOW_BASE_URL = `http://127.0.0.1:${(dashboard.address() as AddressInfo).port}`;
    const response = await fetch(
      `http://127.0.0.1:${(mcp.address() as AddressInfo).port}/.well-known/oauth-protected-resource`,
    );
    const { scopes_supported } = (await response.json()) as {
      scopes_supported: string[];
    };
    assert.deepEqual(scopes_supported.slice(4), ["stores:read", ...extra]);
    for (const server of [dashboard, mcp]) {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    }
  }
});
