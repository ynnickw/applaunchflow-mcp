import assert from "node:assert/strict";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";

const PROJECT = "00000000-0000-4000-8000-000000000001";
const KEYWORD_ID = "00000000-0000-4000-8000-0000000000b1";
const VARIANT_ID = "00000000-0000-4000-8000-0000000000a1";

interface RecordedCall {
  method: string;
  path: string;
  search: string;
  body: any;
}

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  if (!chunks.length) return undefined;
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

test("ASO tools route cleanly to /api/v1/intelligence/*", async () => {
  const calls: RecordedCall[] = [];
  const httpServer = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const body = await readBody(req);
    calls.push({
      method: req.method ?? "GET",
      path: url.pathname,
      search: url.search,
      body,
    });
    res.writeHead(200, { "content-type": "application/json" });
    const fixture: Record<string, unknown> = {
      shortlist: { entries: [] },
      "setup/options": {
        coveredByStore: { app_store: ["us", "de"], google_play: ["us"] },
        keywordLimit: 5,
        keywordsUsed: 3,
        competitorLimit: -1,
      },
      gap: {
        rows: [
          {
            keyword: "planner",
            competitorPositions: { rival: 3, other: null },
          },
        ],
      },
      inspect: {
        keyword: url.searchParams.get("keyword"),
        country: "us",
        lang: "en-US",
        storeProvider: "app_store",
        ownRank: 17,
        results: 200,
        hasMore: true,
        tracked: true,
        popularity: { value: 78, low: 69, high: 82 },
        difficulty: {
          value: 43,
          low: 35,
          high: 51,
          entryBar: 31,
          typicalApp: 46,
          leaders: 63,
        },
        targeting: {
          titlesWithPhrase: 50,
          titlesWithAllWords: 70,
          firstResultStartsWithIt: false,
        },
        top: Array.from({ length: 7 }, (_, i) => ({
          rank: i + 1,
          appId: String(i + 1),
          name: "App " + (i + 1),
          iconUrl: "https://example.test/app.png",
          titleMatch: "partial",
          ratings: 240,
        })),
        related: ["habits", "planner"],
      },
      discover: {
        storeProvider: "app_store",
        country: "us",
        lang: "en-US",
        covered: true,
        candidates: [
          { keyword: "protect", action: "protect", appRank: 1, bestFit: 80 },
          {
            keyword: "planner",
            action: "quick_win",
            relevance: 90,
            appRank: 12,
            popularity: 74,
            difficulty: 31,
            quickPriority: 10,
            reason: "Feature match",
          },
          {
            keyword: "budget",
            action: "quick_win",
            relevance: 68,
            appRank: null,
            quickPriority: 1,
          },
          {
            keyword: "other",
            action: "possible_match",
            fitUncertain: true,
            quickPriority: 100,
          },
        ],
      },
      "app-insights": {
        state: req.method === "GET" ? "missing" : "running",
        result: null,
        computedAt: null,
        canRefreshAt: null,
      },
      keywords: {
        summary: {},
        rows: [
          {
            id: KEYWORD_ID,
            keyword: "planner",
            country: "us",
            lang: "en-US",
            rankStatus: "ranked",
            position: 15,
            delta7d: -7,
            delta30d: 2,
            traffic: 80,
            difficulty: 25,
            fit: { relevance: 83, inListing: "title" },
            ranking: [{ name: "large private row" }],
          },
          {
            keyword: "pending",
            country: "us",
            lang: "en-US",
            position: null,
            rankStatus: "collecting",
            delta7d: null,
          },
          {
            keyword: "other",
            country: "de",
            lang: "de-DE",
            position: 23,
            rankStatus: "ranked",
            delta7d: -20,
          },
        ],
      },
      alerts: { alert: { enabled: true, threshold: 11, notifyTop10: true } },
      "store-performance": {
        status: "ready",
        days: [
          { date: "2026-12-01", visitors: 50, acquisitions: 0 },
          { date: "2026-12-02", visitors: null, acquisitions: null },
          { date: "2026-12-03", visitors: 25, acquisitions: 3 },
        ],
      },
      "listing-update": {
        update: {
          changedAt: "2026-12-01",
          keywords: [
            { keyword: "planner", before: null, now: 10 },
            { keyword: "agenda", before: 12, now: 8 },
          ],
        },
        competitors: [],
      },
    };
    if (url.pathname === "/api/v1/projects/" + PROJECT) {
      res.end(
        JSON.stringify({
          meta: { requestId: "test" },
          data: {
            project: { metadata: { primaryStoreProvider: "google_play" } },
          },
        }),
      );
      return;
    }
    const payload = fixture[url.pathname.slice("/api/v1/intelligence/".length)];
    if (payload) {
      res.end(
        JSON.stringify({ meta: { requestId: "fixture" }, data: payload }),
      );
      return;
    }
    if (
      url.pathname === "/api/v1/intelligence/competitors" &&
      req.method === "GET"
    ) {
      res.end(
        JSON.stringify({
          meta: { requestId: "test" },
          data: {
            competitors: [{ appId: "111" }],
            limit: 5,
            storeProvider: "app_store",
          },
        }),
      );
      return;
    }
    res.end(
      JSON.stringify({
        meta: { requestId: "test" },
        data: { ok: true, path: url.pathname },
      }),
    );
  });

  await new Promise<void>((resolve) =>
    httpServer.listen(0, "127.0.0.1", resolve),
  );
  const { port } = httpServer.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const server = createAppLaunchFlowServer({ baseUrl, token: "test-token" });
  const client = new Client({ name: "intelligence-test", version: "1.0.0" });

  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const call = async (name: string, args: Record<string, unknown>) => {
      const res: any = await client.callTool({ name, arguments: args });
      assert.equal(
        res.isError,
        undefined,
        `${name} failed: ${JSON.stringify(res)}`,
      );
      return res;
    };

    const tools = (await client.listTools()).tools;
    for (const name of [
      "add_keywords",
      "remove_keywords",
      "suggest_keywords",
      "list_keyword_competitors",
    ])
      assert.equal(
        tools.some((t) => t.name === name),
        false,
      );
    assert.equal(
      tools.find((t) => t.name === "analyze_app_fit")?.annotations
        ?.readOnlyHint,
      false,
    );
    const insights = await call("get_aso_overview", {
      projectId: PROJECT,
      country: "VN",
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "GET");
    assert.match(calls[0].search, /lang=vi-VN/);
    assert.equal(insights.structuredContent.data.state, "missing");
    assert.match(insights.content[0].text, /No analysis yet/);
    await call("analyze_app_fit", {
      projectId: PROJECT,
      country: "VN",
      lang: "vi-VN",
      refresh: true,
    });
    assert.deepEqual(calls.at(-1)?.body, {
      projectId: PROJECT,
      country: "vn",
      lang: "vi-VN",
      refresh: true,
    });
    for (const [view, path] of Object.entries({
      setup: "setup",
      access: "access",
      visibility: "keywords/count",
      groups: "groups",
    })) {
      await call("get_aso_overview", { projectId: PROJECT, view });
      assert.equal(calls.at(-1)?.path, "/api/v1/intelligence/" + path);
    }
    const coverage = await call("get_aso_overview", {
      projectId: PROJECT,
      view: "coverage",
    });
    assert.equal(calls.at(-1)?.path, "/api/v1/intelligence/setup/options");
    assert.deepEqual(coverage.structuredContent.data, {
      coveredByStore: { app_store: ["us", "de"], google_play: ["us"] },
      keywordLimit: 5,
      keywordSlotsLeft: 2,
      competitorLimit: "unlimited",
    });
    await call("update_aso_group", {
      projectId: PROJECT,
      scope: "keywords",
      action: "create",
      name: "Core",
      members: ["planner"],
    });
    assert.equal(calls.at(-1)?.method, "POST");
    assert.equal(calls.at(-1)?.path, "/api/v1/intelligence/groups");
    const research = {
      projectId: PROJECT,
      mode: "discover",
      segment: "quick_win",
      limit: 1,
    };
    const result = await call("research_keywords", research);
    const report = result.structuredContent.data;
    assert.equal(report.total, 2);
    assert.equal(report.nextOffset, 1);
    assert.equal(report.rows[0].keyword, "planner");
    assert.equal(result._meta, undefined);
    assert.equal(
      (await call("research_keywords", { ...research, offset: 1 }))
        .structuredContent.data.rows[0].keyword,
      "budget",
    );
    const declines = await call("list_keywords", {
      projectId: PROJECT,
      country: "US",
      view: "declines",
    });
    assert.deepEqual(
      declines.structuredContent.data.rows.map((r: { id: string }) => r.id),
      [KEYWORD_ID],
    );
    assert.doesNotMatch(JSON.stringify(declines), /large private row/);
    const targeted = await call("list_keywords", {
      projectId: PROJECT,
      q: "PLAN",
      minPopularity: 70,
      maxDifficulty: 30,
      sort: "delta30d",
    });
    assert.match(calls.at(-1)!.search, /detail=compact/);
    assert.match(calls.at(-1)!.search, /q=PLAN/);
    assert.equal(targeted.structuredContent.data.rows[0].relevance, 83);
    assert.equal(targeted.structuredContent.data.total, 1);
    const fullRows = await call("list_keywords", {
      projectId: PROJECT,
      q: "planner",
      detail: "full",
    });
    assert.equal(fullRows.structuredContent.data.rows[0].ranking.length, 1);
    const sorted = await call("list_keywords", {
      projectId: PROJECT,
      sort: "rank",
      dir: "desc",
      limit: 1,
    });
    assert.equal(sorted.structuredContent.data.rows[0].keyword, "other");
    assert.equal(sorted.structuredContent.data.nextOffset, 1);
    const match = await call("research_keywords", {
      ...research,
      q: "Plan",
      sort: "opportunity",
      minRelevance: 88,
      maxDifficulty: 35,
    });
    assert.equal(match.structuredContent.data.total, 1);
    assert.equal(match.structuredContent.data.rows[0].keyword, "planner");
    const selected = await call("research_keywords", {
      ...research,
      q: "budget",
      minPopularity: 0,
    });
    assert.equal(selected.structuredContent.data.total, 0);
    const scores = await call("research_keywords", {
      projectId: PROJECT,
      mode: "scores",
      country: "JP",
      keywords: ["習慣"],
    });
    assert.match(calls.at(-1)!.search, /lang=ja-JP/);
    assert.equal(scores.structuredContent.data.lang, "ja-JP");
    await call("research_keywords", {
      projectId: PROJECT,
      mode: "relevance",
      country: "DE",
      lang: "de-DE",
      keywords: ["Planer"],
    });
    assert.equal(calls.at(-1)?.body.country, "de");
    await call("research_apps", {
      projectId: PROJECT,
      view: "signals",
      appIds: ["123", "456"],
    });
    assert.match(calls.at(-1)!.search, /apps=123%0A456/);
    await call("inspect_store_listing", {
      projectId: PROJECT,
      view: "live_markets",
    });
    assert.equal(calls.at(-1)?.path, "/api/v1/intelligence/live-listings");
    const impact = await call("get_aso_impact", {
      projectId: PROJECT,
      view: "listing_update",
      country: "de",
      limit: 1,
    });
    assert.equal(impact.structuredContent.data.rows[0].before, null);
    assert.match(calls.at(-1)!.search, /lang=de-DE/);
    assert.equal(impact.structuredContent.data.nextOffset, 1);
    const nextImpact = await call("get_aso_impact", {
      projectId: PROJECT,
      view: "listing_update",
      country: "de",
      offset: 1,
    });
    assert.equal(nextImpact.structuredContent.data.rows[0].keyword, "agenda");
    assert.equal(nextImpact.structuredContent.data.nextOffset, undefined);
    await call("get_aso_impact", {
      projectId: PROJECT,
      view: "release_impact",
      storeProvider: "google_play",
    });
    assert.equal(
      calls.at(-1)?.path,
      "/api/v1/intelligence/store-performance/play-releases",
    );
    await call("update_keyword_alerts", {
      projectId: PROJECT,
      enabled: true,
      weeklyDigest: true,
    });
    assert.equal(calls.at(-1)?.body.threshold, 11);
    assert.equal(calls.at(-1)?.body.notifyTop10, true);
    const prior = calls.length;
    for (const [name, args] of [
      ["update_aso_group", { scope: "keywords", action: "delete" }],
      ["research_keywords", { mode: "cluster", keyword: "planner" }],
      ["research_keywords", { mode: "inspect" }],
      [
        "revise_store_listing",
        {
          action: "preview",
          variantId: VARIANT_ID,
          storeProvider: "app_store",
          country: "us",
          language: "en-US",
          keywords: Array(6).fill("test"),
        },
      ],
      ["get_aso_impact", { view: "store_performance", length: 30 }],
      [
        "get_keyword_history",
        { trackedKeywordId: KEYWORD_ID, appId: "999", view: "turnover" },
      ],
    ] as const)
      assert.equal(
        (
          await client.callTool({
            name,
            arguments: { projectId: PROJECT, ...args },
          })
        ).isError,
        true,
        name,
      );
    assert.equal(calls.length, prior);

    await call("list_keywords", {
      projectId: PROJECT,
      storeProvider: "app_store",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/keywords");

    await call("get_keyword_history", {
      projectId: PROJECT,
      trackedKeywordId: KEYWORD_ID,
      appId: "999",
      view: "full",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/keywords/history");
    assert.doesNotMatch(calls.at(-1)!.search, /view=/);
    assert.match(calls.at(-1)!.search, /appId=999/);

    await call("get_keyword_history", {
      projectId: PROJECT,
      trackedKeywordId: KEYWORD_ID,
      view: "turnover",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/keywords/history");
    assert.match(calls.at(-1)!.search, /view=turnover/);
    assert.doesNotMatch(calls.at(-1)!.search, /appId=/);

    const inspection = await call("research_keywords", {
      projectId: PROJECT,
      mode: "inspect",
      keyword: "habit tracker",
      country: "us",
      includeAppDetails: false,
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/inspect");
    assert.match(calls.at(-1)!.search, /appDetails=deferred/);
    const evidence = inspection.structuredContent.data;
    assert.equal(evidence.top.length, 5);
    assert.equal(evidence.availableApps, 7);
    assert.equal(evidence.nextOffset, 5);
    assert.equal(evidence.top[0].iconUrl, undefined);
    assert.equal(evidence.difficulty.entryBar, 31);
    assert.equal(inspection._meta, undefined);
    const detail = await call("research_keywords", {
      projectId: PROJECT,
      mode: "inspect",
      keyword: "habit tracker",
      detail: "full",
      offset: evidence.nextOffset,
    });
    assert.deepEqual(
      detail.structuredContent.data.top.map((r: { rank: number }) => r.rank),
      [6, 7],
    );
    assert.ok(detail.structuredContent.data.top[0].iconUrl);
    assert.equal(detail.structuredContent.data.nextOffset, undefined);

    await call("research_keywords", {
      projectId: PROJECT,
      mode: "discover",
      focus: "habits",
      limit: 10,
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/discover");
    assert.match(calls.at(-1)!.search, /limit=200/);

    await call("research_keywords", {
      projectId: PROJECT,
      mode: "suggest",
      country: "de",
      creativeBrief: "  Train travel ",
      excludeKeywords: ["test"],
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/keywords/suggest");
    assert.equal(calls.at(-1)!.method, "POST");

    assert.equal(calls.at(-1)!.body.creativeBrief, "Train travel");
    assert.deepEqual(calls.at(-1)!.body.excludeKeywords, ["test"]);

    const gap = await call("research_keywords", {
      projectId: PROJECT,
      mode: "gap",
      country: "us",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/gap");
    assert.deepEqual(gap.structuredContent.data.rows[0].competitorPositions, {
      rival: 3,
      other: null,
    });

    await call("research_keywords", {
      projectId: PROJECT,
      mode: "ranked",
      appId: "12345",
      q: "habit",
      limit: 5,
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/ranked");
    assert.match(calls.at(-1)!.search, /limit=10/);

    await call("research_keywords", {
      projectId: PROJECT,
      mode: "scores",
      keywords: ["habit", "routine"],
      country: "us",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/keywords/scores");
    assert.match(calls.at(-1)!.search, /keyword=habit&keyword=routine/);

    await call("research_keywords", {
      projectId: PROJECT,
      mode: "typeahead",
      q: "hab",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/typeahead");
    assert.match(calls.at(-1)!.search, /country=us/);

    const shortTypeahead: any = await client.callTool({
      name: "research_keywords",
      arguments: { projectId: PROJECT, mode: "typeahead", q: "a" },
    });
    assert.equal(shortTypeahead.isError, true);

    await call("research_keywords", {
      projectId: PROJECT,
      mode: "markets",
      country: "us",
      detail: "full",
    });
    const lastTwo = calls
      .slice(-2)
      .map((c) => c.path)
      .sort();
    assert.deepEqual(lastTwo, [
      "/api/v1/intelligence/market-overview",
      "/api/v1/intelligence/markets",
    ]);

    await call("research_keywords", {
      projectId: PROJECT,
      mode: "translate",
      keywords: ["habit tracker"],
      country: "de",
      lang: "de-DE",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/keywords/translate");
    assert.equal(calls.at(-1)?.body.storeProvider, "google_play");

    await call("get_keyword_shortlist", { projectId: PROJECT });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/shortlist");

    await call("update_keyword_shortlist", {
      projectId: PROJECT,
      action: "save",
      storeProvider: "app_store",
      country: "us",
      lang: "en-US",
      keyword: "habit tracker",
      source: "discover",
      popularity: 65,
      difficulty: 40,
      opportunity: 39,
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/shortlist");
    assert.equal(calls.at(-1)!.body.action, "save");

    await call("get_competitors", { projectId: PROJECT, view: "suggested" });
    assert.equal(
      calls.at(-1)!.path,
      "/api/v1/intelligence/competitors/suggested",
    );

    await call("get_competitors", {
      projectId: PROJECT,
      view: "ratings",
      days: 30,
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/ratings");
    assert.match(calls.at(-1)!.search, /country=us/);

    await call("update_competitors", {
      projectId: PROJECT,
      action: "replace",
      appIds: ["555"],
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/competitors");
    assert.equal(calls.at(-1)!.method, "PUT");

    await call("research_apps", {
      projectId: PROJECT,
      view: "charts",
      country: "us",
      chart: "top_free",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/charts");

    await call("research_apps", {
      projectId: PROJECT,
      view: "rising",
      phrases: "habit tracker",
      metric: "audience",
      days: "7",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/app-research");
    assert.match(calls.at(-1)!.search, /view=momentum/);
    assert.match(calls.at(-1)!.search, /metric=audience/);

    await call("research_apps", {
      projectId: PROJECT,
      view: "developer",
      appId: "12345",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/app-research");
    assert.match(calls.at(-1)!.search, /view=developer/);

    await call("inspect_store_listing", {
      projectId: PROJECT,
      view: "coverage",
      includeComparison: true,
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/listing-coverage");
    assert.match(calls.at(-1)!.search, /comparison=1/);

    await call("inspect_store_listing", {
      projectId: PROJECT,
      view: "history",
      appId: "12345",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/listings");

    await call("revise_store_listing", {
      projectId: PROJECT,
      action: "preview",
      variantId: VARIANT_ID,
      storeProvider: "app_store",
      country: "us",
      language: "en-US",
      keywords: ["habit tracker"],
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/listing-revision");
    assert.equal(calls.at(-1)!.method, "POST");

    await call("revise_store_listing", {
      projectId: PROJECT,
      action: "save",
      token: "signed.tok",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/listing-revision");
    assert.equal(calls.at(-1)!.method, "PUT");

    await call("get_aso_impact", { projectId: PROJECT });
    assert.equal(
      calls.at(-1)!.path,
      "/api/v1/intelligence/store-performance/play-releases",
    );
    await call("get_aso_impact", {
      projectId: PROJECT,
      view: "release_impact",
      storeProvider: "app_store",
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/release-impact");
    assert.match(calls.at(-1)!.search, /country=us/);

    const performance = await call("get_aso_impact", {
      projectId: PROJECT,
      view: "store_performance",
      country: "worldwide",
      length: 28,
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/store-performance");

    assert.deepEqual(performance.structuredContent.data.metrics, [
      { metric: "visitors", total: 75, reportedDays: 2 },
      { metric: "acquisitions", total: 3, reportedDays: 2 },
      { metric: "installs", total: null, reportedDays: 0 },
    ]);
    assert.equal(performance.structuredContent.data.days, undefined);
    const daily = await call("get_aso_impact", {
      projectId: PROJECT,
      view: "store_performance",
      detail: "full",
    });
    assert.equal(daily.structuredContent.data.days[1].visitors, null);
    await call("get_keyword_alerts", { projectId: PROJECT });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/alerts");

    await call("update_keyword_alerts", {
      projectId: PROJECT,
      enabled: true,
      threshold: 5,
      notifyTop10: true,
      weeklyDigest: true,
    });
    assert.equal(calls.at(-1)!.path, "/api/v1/intelligence/alerts");
    assert.equal(calls.at(-1)!.method, "PUT");
  } finally {
    await client.close();
    await server.close();
    httpServer.close();
  }
});
