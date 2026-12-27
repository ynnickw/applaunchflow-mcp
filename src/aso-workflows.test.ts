import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";
import { groups } from "./compact-catalog.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const variantId = "00000000-0000-4000-8000-000000000002";
const apple = { storeProvider: "app_store", country: "us", lang: "en-US" };
const play = { ...apple, storeProvider: "google_play" };
const german = { ...apple, country: "de", lang: "de-DE" };
const term = "sleep sounds";
const ticket = "preview".repeat(10);
type Row = Record<string, unknown>;
const tracked = (market: typeof apple, n: number, keyword = term) => ({
  ...market,
  keyword,
  id: "00000000-0000-4000-8000-" + String(n).padStart(12, "0"),
  position: 12,
  rankStatus: "ranked",
  delta7d: -4,
  traffic: 49,
  difficulty: 37,
  opportunity: 31,
  fit: { relevance: 86 },
});

async function session(t: TestContext, compact: boolean) {
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://fixture.invalid", token: "fixture" },
    { hosted: true, compact },
  );
  const client = new Client({ name: "aso-workflow", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  t.after(async () => {
    await client.close();
    await server.close();
  });
  const requests: { method: string; path: string; input: Row }[] = [];
  let rows = [tracked(apple, 1), tracked(german, 2), tracked(play, 3)];
  const entries: Row[] = [
    { ...german, keyword: "schlaf" },
    { ...play, keyword: term },
  ];
  let competitors = ["123"];
  let savedGroups: Row[] = [];
  let alerts = {
    enabled: true,
    threshold: 7,
    notifyTop10: true,
    weeklyDigest: false,
  };
  const candidates = [
    {
      keyword: "ambient rain",
      action: "quick_win",
      relevance: 90,
      difficulty: 23,
      popularity: 62,
      opportunity: 65,
    },
    {
      keyword: "missing",
      action: "quick_win",
      relevance: 80,
      difficulty: null,
      popularity: 66,
      opportunity: 88,
    },
  ];
  const data = (path: string, method: string, input: Row) => {
    switch (path) {
      case "/projects/" + projectId:
        return {
          project: {
            id: projectId,
            name: "Rest",
            metadata: {
              primaryStoreProvider: "google_play",
              googlePlayPackageName: "org.example.rest",
              appleAppId: "1234",
            },
          },
        };
      case "access":
        return { access: "enabled" };
      case "setup/options":
        return {
          coveredByStore: { app_store: ["us", "de", "gb"], google_play: ["us"] },
          keywordLimit: 20,
          keywordsUsed: new Set(
            rows.map((r) => JSON.stringify([r.keyword, r.country, r.lang])),
          ).size,
          competitorLimit: 5,
        };
      case "app-insights":
        return {
          state: "missing",
          computedAt: null,
          result: null,
          mode: "published",
          canRefreshAt: null,
        };
      case "discover":
        return { ...apple, covered: true, candidates };
      case "inspect":
        return {
          ...apple,
          keyword: input.keyword,
          top: [{ appId: "456", rank: 1, name: "Rain" }],
        };
      case "keywords": {
        if (input.detail === "identities") return { trackedKeywords: rows };
        const store = input.storeProvider ?? "google_play";
        const available = rows.filter(
          (r) =>
            r.storeProvider === store &&
            (!input.country || input.country === r.country) &&
            (!input.lang ||
              String(input.lang).toLowerCase() === r.lang.toLowerCase()),
        );
        return {
          storeProvider: store,
          rows: available,
          ...(!input.detail ? { trackedKeywords: rows } : {}),
          summary: {},
          limit: 20,
        };
      }
      case "keywords/changes": {
        const { countries, keywords, targets, removeIds } = input as {
          countries: { country: string; lang: string }[];
          keywords: string[];
          targets: { storeProvider: string }[];
          removeIds: string[];
        };
        rows = rows.filter((r) => !removeIds.includes(r.id));
        for (const target of targets)
          for (const market of countries)
            for (const kw of keywords)
              rows.push(
                tracked({ ...market, ...target }, rows.length + 10, kw),
              );
        return {
          ok: true,
          trackedCount: targets.length * countries.length * keywords.length,
        };
      }
      case "keywords/history":
        return {
          points: [{ date: "2026-12-01", position: 9 }],
          days: 30,
          ranking: [{ appId: "456", name: "Large SERP" }],
          top10Turnover: null,
        };
      case "shortlist":
        if (method === "POST") {
          const entry = input.entry as Row;
          entries.push(entry);
          return { entry };
        }
        return { entries };
      case "listing-revision":
        if (method === "POST")
          return {
            token: ticket,
            targets: input.keywords,
            fields: [
              { field: "title", before: "Rest", after: "Rest with Rain" },
            ],
          };
        return { variantId: "00000000-0000-4000-8000-000000000003" };
      case "listing-coverage":
        return { listing: null, published: { text: { title: "Rest" } } };
      case "relevance":
        return {
          rows: (input.keywords as string[]).map((keyword) => ({
            keyword,
            relevance: 90,
          })),
        };
      case "competitors":
        if (method === "PUT") competitors = input.appIds as string[];
        return {
          storeProvider: input.storeProvider,
          limit: 5,
          competitors: competitors.map((appId) => ({ appId })),
        };
      case "gap":
        return {
          ...apple,
          rows: [
            {
              keyword: term,
              bucket: "missing",
              competitorPositions: { "456": 4 },
              position: null,
            },
          ],
        };
      case "groups":
        if (method === "GET") return { groups: savedGroups, canManage: true };
        if (input.action === "delete") {
          savedGroups = savedGroups.filter((g) => g.id !== input.id);
          return { deleted: input.id };
        }
        savedGroups.push({
          id: variantId,
          name: input.name,
          members: input.members,
        });
        return { group: savedGroups.at(-1) };
      case "alerts":
        if (method === "PUT") alerts = { ...alerts, ...input };
        return {
          alert: alerts,
          stores: ["app_store", "google_play"],
          entitled: true,
        };
      case "store-performance":
        return {
          status: "ready",
          days: [
            { date: "2026-12-01", visitors: 50, acquisitions: 0 },
            { date: "2026-12-02", visitors: null, acquisitions: null },
          ],
        };
      default:
        throw Error("Unexpected fixture request " + path);
    }
  };
  t.mock.method(globalThis, "fetch", async (input: URL, init: RequestInit) => {
    const url = new URL(input);
    assert.equal(url.origin, "https://fixture.invalid");
    const path = url.pathname.replace(/^\/api\/v1(\/intelligence\/)?/, "");
    const method = init.method ?? "GET";
    const body =
      method === "GET"
        ? Object.fromEntries(url.searchParams)
        : JSON.parse(String(init.body));
    if (!path.startsWith("/projects/")) assert.equal(body.projectId, projectId);
    requests.push({ path, method, input: body });
    return Response.json({
      data: data(path, method, body),
      meta: { requestId: "local" },
    });
  });
  const tools = (await client.listTools()).tools.map((t) => t.name);
  const run = async (action: string, args: Row = {}) => {
    const input = { projectId, ...args };
    const group =
      compact &&
      Object.keys(groups).find((name) => groups[name].includes(action));
    assert.ok(tools.includes(group || action), action);
    return client.callTool({
      name: group || action,
      arguments: group ? { action, input } : input,
    });
  };
  const read = async (action: string, args: Row = {}) => {
    const result = await run(action, args);
    assert.ok(
      !result.isError,
      action + " " + JSON.stringify(result.content).slice(0, 300),
    );
    return (result.structuredContent as { data: Row }).data;
  };
  return { run, read, requests, rows: () => rows };
}

for (const compact of [false, true]) {
  const profile = compact ? "compact" : "full";
  test(
    profile +
      " • find a quick win, check intent, shortlist it, preview copy and save a separate draft",
    async (t) => {
      const { read, requests } = await session(t, compact);
      assert.equal(
        (await read("get_aso_overview", { ...apple })).state,
        "missing",
      );
      const ideas = await read("research_keywords", {
        ...apple,
        mode: "discover",
        segment: "quick_win",
        minRelevance: 75,
        minPopularity: 30,
        maxDifficulty: 55,
        sort: "opportunity",
      });
      assert.equal(ideas.total, 1);
      const [pick] = ideas.rows as Row[];
      const keyword = pick.keyword;
      assert.equal(
        (
          await read("research_keywords", {
            ...apple,
            mode: "inspect",
            keyword,
          })
        ).keyword,
        keyword,
      );
      await read("update_keyword_shortlist", {
        ...apple,
        keyword,
        action: "save",
        source: "discover",
        popularity: pick.popularity,
        difficulty: pick.difficulty,
        opportunity: pick.opportunity,
      });
      const list = await read("get_keyword_shortlist", apple);
      assert.deepEqual(
        (list.entries as Row[]).map((r) => r.keyword),
        [keyword],
      );
      const first = await read("get_keyword_shortlist", {
        storeProvider: "app_store",
        limit: 1,
      });
      assert.equal(first.total, 2);
      assert.equal(first.nextOffset, 1);
      const second = await read("get_keyword_shortlist", {
        storeProvider: "app_store",
        limit: 1,
        offset: first.nextOffset,
      });
      assert.equal(second.nextOffset, undefined);
      assert.deepEqual(second.entries, list.entries);
      const preview = await read("revise_store_listing", {
        action: "preview",
        variantId,
        storeProvider: apple.storeProvider,
        country: apple.country,
        language: apple.lang,
        keywords: [keyword],
      });
      const title = (preview.fields as Row[])[0].after;
      const widget = await read("show_aso_view", {
        ...apple,
        view: "listing",
        listing: { title },
      });
      assert.equal(widget.view, "listing");
      assert.ok(!requests.some((r) => r.method === "PUT"));
      const saved = await read("revise_store_listing", {
        action: "save",
        token: preview.token,
      });
      assert.notEqual(saved.variantId, variantId);
      assert.deepEqual(requests.at(-1)?.input, { projectId, token: ticket });
    },
  );
  test(
    profile +
      " • add tracking across stores, review a decline and remove just the US iOS row",
    async (t) => {
      const { read, rows, requests } = await session(t, compact);
      const before = await read("get_aso_overview", { view: "coverage" });
      assert.equal(before.keywordSlotsLeft, 18);
      await read("update_keywords", {
        addKeywords: ["rain"],
        storeProviders: ["app_store", "google_play"],
        country: "US",
      });
      assert.equal(
        (await read("list_keywords", {})).storeProvider,
        "google_play",
      );
      assert.equal(
        (await read("get_aso_overview", { view: "coverage" })).keywordSlotsLeft,
        17,
      );
      const report = await read("list_keywords", {
        ...apple,
        lang: "en",
        view: "declines",
      });
      assert.equal(report.total, 2);
      assert.equal(report.lang, "en-US");
      const selected = (report.rows as Row[]).find((r) => r.keyword === term)!;
      const history = await read("get_keyword_history", {
        trackedKeywordId: selected.id,
        view: "positions",
        appId: "456",
      });
      assert.ok(Array.isArray(history.points));
      assert.equal(history.ranking, undefined);
      await read("update_keywords", {
        ...apple,
        removeKeywordIds: [selected.id],
      });
      assert.equal(requests.at(-2)?.input.detail, "identities");
      assert.deepEqual(
        rows()
          .filter((r) => r.keyword === term)
          .map((r) => r.id),
        [tracked(german, 2).id, tracked(play, 3).id],
      );
      assert.equal((await read("list_keywords", apple)).total, 1);
    },
  );
  test(
    profile +
      " • move a phrase between countries without losing it or mirroring every market",
    async (t) => {
      const { run, read, requests, rows } = await session(t, compact);
      const destination = {
        country: "gb",
        lang: "en-GB",
        storeProvider: "app_store",
      };
      const mirror = await run("update_keywords", {
        country: "gb",
        mirrors: [{ from: "app_store", to: "google_play" }],
      });
      assert.ok(mirror.isError);
      assert.equal(requests.length, 0);
      const both = await run("update_keywords", {
        storeProvider: "app_store",
        country: "gb",
        addKeywords: [term],
        removeKeywords: [term],
        removeCountries: ["us"],
      });
      assert.ok(both.isError);
      assert.equal(requests.filter((r) => r.method === "POST").length, 0);
      assert.equal(rows().length, 3);
      await read("update_keywords", { ...destination, addKeywords: [term] });
      assert.equal((await read("list_keywords", destination)).total, 1);
      await read("update_keywords", {
        ...apple,
        removeKeywordIds: [tracked(apple, 1).id],
      });
      assert.deepEqual(
        rows().map((r) => [r.storeProvider, r.country]),
        [
          ["app_store", "de"],
          ["google_play", "us"],
          ["app_store", "gb"],
        ],
      );
    },
  );
  test(
    profile + " • wrong or contradictory removal scopes never mutate tracking",
    async (t) => {
      const { run, requests, rows } = await session(t, compact);
      for (const scope of [
        { store: "app_store" },
        { appId: "456" },
        { removeCountries: [] },
        { country: "de", removeCountries: ["us"] },
        { country: "us", countries: [{ country: "de", lang: "de-DE" }] },
        { storeProvider: "app_store", storeProviders: ["google_play"] },
        { storeProviders: ["google_play", "google_play"] },
      ]) {
        const result = await run("update_keywords", {
          removeKeywords: [term],
          ...scope,
        });
        assert.ok(result.isError, JSON.stringify(scope));
      }
      assert.equal(rows().length, 3);
      assert.equal(requests.length, 0);
    },
  );
  test(
    profile +
      " • inspect one tracked keyword with shorthand locale, then check Play totals and digest settings",
    async (t) => {
      const { read, requests } = await session(t, compact);
      const view = await read("show_aso_view", {
        ...apple,
        lang: "en",
        keywords: [term],
        view: "keywords",
      });
      assert.equal(view.lang, "en-US");
      assert.ok(
        requests.some(
          (r) =>
            r.path === "keywords/history" &&
            r.input.trackedKeywordId === tracked(apple, 1).id,
        ),
      );
      const performance = await read("get_aso_impact", {
        view: "store_performance",
      });
      assert.equal(performance.storeProvider, "google_play");
      assert.deepEqual((performance.metrics as Row[])[1], {
        metric: "acquisitions",
        total: 0,
        reportedDays: 1,
      });
      await read("update_keyword_alerts", {
        enabled: true,
        weeklyDigest: true,
      });
      const { alert } = await read("get_keyword_alerts");
      assert.equal((alert as Row).threshold, 7);
      assert.equal((alert as Row).weeklyDigest, true);
      assert.equal(requests.filter((r) => r.method === "PUT").length, 1);
    },
  );

  test(
    profile +
      " • retry a competitor addition, inspect a gap and save a group without changing tracking",
    async (t) => {
      const { read, requests, rows } = await session(t, compact);
      const storeProvider = "app_store";
      const add = { action: "add", storeProvider, appIds: ["456", "456"] };
      assert.equal((await read("update_competitors", add)).added, 1);
      assert.equal((await read("update_competitors", add)).added, 0);
      assert.equal(requests.filter((r) => r.method === "PUT").length, 1);
      assert.deepEqual(
        (await read("get_competitors", { storeProvider })).competitors,
        [{ appId: "123" }, { appId: "456" }],
      );
      const gaps = await read("research_keywords", {
        ...apple,
        lang: "en",
        mode: "gap",
      });
      assert.equal(requests.at(-1)?.input.lang, apple.lang);
      const [gap] = gaps.rows as Row[];
      assert.equal(gap.bucket, "missing");
      assert.deepEqual(gap.competitorPositions, { "456": 4 });
      const { group } = await read("update_aso_group", {
        scope: "keywords",
        action: "create",
        name: "Missing terms",
        members: [gap.keyword],
      });
      const groups = { view: "groups", scope: "keywords" };
      assert.deepEqual((await read("get_aso_overview", groups)).groups, [
        group,
      ]);
      await read("update_aso_group", {
        scope: "keywords",
        action: "delete",
        id: (group as Row).id,
      });
      assert.deepEqual((await read("get_aso_overview", groups)).groups, []);
      assert.equal(rows().length, 3);
      assert.ok(!requests.some((r) => r.path === "keywords/changes"));
    },
  );
  test(
    profile +
      " • refuse to save a preview under a different market or silently reuse a token",
    async (t) => {
      const { run, requests } = await session(t, compact);
      const scope = {
        variantId,
        country: "de",
        language: "de-DE",
        storeProvider: "app_store",
        token: ticket,
      };
      for (const action of ["preview", "save"])
        assert.ok(
          (await run("revise_store_listing", { ...scope, action })).isError,
        );
      assert.equal(requests.length, 0);
    },
  );
}
