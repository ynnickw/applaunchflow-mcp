import {
  defaultLangForCountry,
  marketLanguage,
  sameLanguage,
} from "./intelligence-locale.js";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  AppLaunchFlowApiError,
  type AppLaunchFlowClient,
} from "../client/api.js";
import { ToolInputError } from "../telemetry.js";
import { registerIntelligenceWorkspace } from "./intelligence-workspace.js";
import { registerAsoView } from "./aso-view.js";
import {
  intelligenceReport,
  performanceReport,
} from "./intelligence-report.js";
import {
  pageOf,
  readUntilRanked,
  uncoveredMarkets,
  withoutArtwork,
} from "./intelligence-reads.js";
import { fail, ok } from "./utils.js";

type StoreProvider = "app_store" | "google_play";

const storeProviderSchema = z
  .enum(["app_store", "google_play"])
  .optional()
  .describe(
    "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
  );

const scoreFilters = {
  minRelevance: z.number().min(0).max(100).optional(),
  minPopularity: z.number().min(0).max(100).optional(),
  maxDifficulty: z.number().min(0).max(100).optional(),
};
const countrySchema = z
  .string()
  .regex(/^[A-Za-z]{2}$/)
  .optional()
  .describe("Two-letter ISO storefront country code, e.g. us, de, gb, jp.");

const langSchema = z
  .string()
  .min(2)
  .max(16)
  .optional()
  .describe(
    "Storefront language such as en-US or de-DE. A two-letter code uses the market region.",
  );

const marketSchema = z
  .object({
    country: z
      .string()
      .regex(/^[A-Za-z]{2}$/)
      .describe("Two-letter ISO country code, e.g. us, de."),
    lang: z
      .string()
      .min(2)
      .max(16)
      .describe("BCP-47 storefront language, e.g. en-US, de-DE."),
  })
  .strict();

type TrackedKeyword = {
  id: string;
  storeProvider: StoreProvider;
  keyword: string;
  country: string;
  lang: string;
};

function normalizeKeyword(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function selectTrackedKeywordIds(
  tracked: TrackedKeyword[],
  selection: {
    keywords?: string[];
    trackedKeywordIds?: string[];
    storeProvider?: StoreProvider;
    countries?: string[];
    lang?: string;
    markets?: Array<{ country: string; lang: string }>;
  },
): { ids: string[]; missing: string[] } {
  const ids = new Set(selection.trackedKeywordIds ?? []);
  const known = new Set(
    tracked
      .filter(
        (row) =>
          (!selection.lang || sameLanguage(selection.lang, row)) &&
          (!selection.markets ||
            selection.markets.some(
              (m) =>
                m.country.toLowerCase() === row.country.toLowerCase() &&
                sameLanguage(m.lang, row),
            )) &&
          (!selection.storeProvider ||
            selection.storeProvider === row.storeProvider) &&
          (!selection.countries ||
            selection.countries.some(
              (country) => country.toLowerCase() === row.country.toLowerCase(),
            )),
      )
      .map((row) => row.id),
  );
  const missing = [...ids].filter((id) => !known.has(id));
  for (const keyword of selection.keywords ?? []) {
    const wanted = normalizeKeyword(keyword);
    const matches = tracked.filter(
      (row) => known.has(row.id) && normalizeKeyword(row.keyword) === wanted,
    );
    if (!matches.length) missing.push(keyword);
    for (const row of matches) ids.add(row.id);
  }
  return { ids: [...ids].filter((id) => known.has(id)), missing };
}

async function withRelevance(
  client: AppLaunchFlowClient,
  projectId: string,
  rows: Array<Record<string, unknown>>,
) {
  const languages = new Map<string, typeof rows>();
  for (const row of rows) {
    const lang = String(row.lang);
    languages.set(lang, [...(languages.get(lang) ?? []), row]);
  }
  const scored = await Promise.all(
    [...languages].map(async ([lang, group]) => {
      const relevance = new Map<string, unknown>();
      for (let start = 0; start < group.length; start += 200) {
        const { rows: found } = await client.requestJson<{
          rows: Array<{ keyword: string; relevance: number | null }>;
        }>("/api/v1/intelligence/relevance", {
          method: "POST",
          body: {
            projectId,
            storeProvider: group[0].storeProvider,
            country: group[0].country,
            lang,
            keywords: group
              .slice(start, start + 200)
              .map(({ keyword }) => keyword),
          },
        });
        for (const row of found)
          relevance.set(normalizeKeyword(row.keyword), row.relevance);
      }
      return group.map((row) => ({
        ...row,
        relevance: relevance.get(normalizeKeyword(String(row.keyword))) ?? null,
      }));
    }),
  );
  return scored.flat();
}

async function primaryStore(
  client: AppLaunchFlowClient,
  projectId: string,
): Promise<StoreProvider> {
  const project = await client.getProject(projectId);
  const meta = project?.project?.metadata ?? project?.metadata ?? {};
  return (
    meta.primaryStoreProvider ??
    (meta.googlePlayPackageName && !meta.appleAppId
      ? "google_play"
      : "app_store")
  );
}

const resolveLang = (lang: string | undefined, country: string) =>
  lang ? marketLanguage(lang, country) : defaultLangForCountry(country);

const detailSchema = z
  .enum(["compact", "full"])
  .default("compact")
  .describe("Full adds artwork URLs and every raw field.");

type Reading = {
  day: string;
  count: number | null;
  rating: number | null;
  version?: string | null;
};

function ratingGrowth({
  readings = [],
  ...app
}: Record<string, unknown> & { readings?: Reading[] }) {
  const counted = readings.filter(({ count }) => count != null);
  const first = counted[0];
  const last = counted.at(-1);
  const versioned = readings.filter(({ version }) => version);
  const versions = versioned.flatMap(({ day, version }, index) =>
    index && version !== versioned[index - 1].version ? [{ day, version }] : [],
  );
  return {
    ...app,
    from: first?.day,
    to: last?.day,
    ratings: last?.count ?? null,
    newRatings:
      first && last && first !== last ? last.count! - first.count! : null,
    rating: last?.rating ?? null,
    ratingBefore: first?.rating ?? null,
    versions,
  };
}

function competitorIds(value: unknown): string[] {
  const competitors =
    value && typeof value === "object"
      ? (value as { competitors?: unknown }).competitors
      : undefined;
  return Array.isArray(competitors)
    ? competitors
        .map((entry) =>
          entry && typeof entry === "object"
            ? String((entry as { appId?: unknown }).appId ?? "")
            : "",
        )
        .filter(Boolean)
    : [];
}

export function registerIntelligenceTools(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  registerAsoView(server, client, { defaultLangForCountry });
  registerIntelligenceWorkspace(server, client, defaultLangForCountry);
  server.registerTool(
    "list_keywords",
    {
      title: "List Tracked Keywords",
      description:
        "Review tracked keywords by market. Filter movers, declines, top 10 or missing observations. Compact pages include tracked IDs, rank, rank status, popularity, difficulty, opportunity and 7-day changes. Use detail=full for SERP and historical evidence. Filter by q and score thresholds, then sort before paging. Thresholds exclude unknown scores. App relevance is added when you sort or filter by it, which needs a country. The summary covers the selected country and language.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        storeProvider: storeProviderSchema,
        country: countrySchema,
        lang: langSchema,
        ...scoreFilters,
        q: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .optional()
          .describe("Case-insensitive keyword substring."),
        sort: z
          .enum([
            "keyword",
            "rank",
            "delta7d",
            "delta30d",
            "relevance",
            "difficulty",
            "popularity",
            "opportunity",
            "observedAt",
          ])
          .optional(),
        dir: z.enum(["asc", "desc"]).optional(),
        view: z
          .enum(["all", "movers", "declines", "top_10", "unobserved"])
          .default("all"),
        limit: z.number().int().min(1).max(100).default(25),
        offset: z.number().int().min(0).default(0),
        detail: z.enum(["compact", "full"]).default("compact"),
      }),
    },
    async (args) => {
      try {
        if (args.dir && !args.sort)
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Specify a sort key with dir.",
          );
        if (args.lang && args.country)
          args = { ...args, lang: marketLanguage(args.lang, args.country) };
        const byRelevance =
          args.minRelevance != null || args.sort === "relevance";
        if (byRelevance && !args.country)
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Relevance is scored per market. Add country to sort or filter by it.",
          );
        const data = await readUntilRanked(() =>
          client.listKeywords({
            detail: args.detail,
            country: args.country?.toLowerCase(),
            lang: args.country ? args.lang : undefined,
            q: args.q,
            projectId: args.projectId,
            storeProvider: args.storeProvider,
          }),
        );
        if (byRelevance)
          data.rows = await withRelevance(client, args.projectId, data.rows);
        return intelligenceReport("tracked", data, args);
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "update_keywords",
    {
      title: "Update Tracked Keywords",
      description:
        "Atomically adds, removes, and/or cross-store mirrors tracked keywords. Supports multi-market additions (keywords x countries <= 250), removal by removeKeywordIds or keyword text (unscoped text matches all stores and markets), and mirroring between app_store and google_play. Do not add and remove the same term in one store together.",
      inputSchema: z.strictObject({
        projectId: z.string().uuid(),
        addKeywords: z
          .array(z.string().trim().min(1).max(100))
          .max(250)
          .optional()
          .describe(
            "Over 50 terms requires one store, one market and no removals or mirrors.",
          ),
        storeProvider: storeProviderSchema.describe(
          "Sets the store for additions and removals. Defaults to the primary store for additions and all stores for removals.",
        ),
        storeProviders: z
          .array(z.enum(["app_store", "google_play"]))
          .min(1)
          .max(2)
          .optional()
          .describe(
            "Select stores instead of storeProvider. Use each store once.",
          ),
        country: countrySchema,
        lang: langSchema,
        countries: z
          .array(marketSchema)
          .min(1)
          .max(50)
          .optional()
          .describe(
            "Markets instead of country and lang (keywords x countries <= 250).",
          ),
        appId: z
          .string()
          .min(1)
          .optional()
          .describe(
            "For additions only. Must match the linked app. Use tracked IDs to scope removals.",
          ),
        removeKeywordIds: z
          .array(z.string().uuid())
          .max(500)
          .optional()
          .describe("Tracked keyword row UUIDs to stop tracking."),
        removeKeywords: z
          .array(z.string().trim().min(1).max(100))
          .max(100)
          .optional()
          .describe(
            "Keyword strings to stop tracking (scoped by store, countries and language when provided. Unscoped text matches every tracked market and store).",
          ),
        removeCountries: z
          .array(z.string().regex(/^[A-Za-z]{2}$/))
          .min(1)
          .max(50)
          .optional()
          .describe(
            "Restrict removals to these countries, including explicit IDs.",
          ),
        mirrors: z
          .array(
            z
              .object({
                from: z.enum(["app_store", "google_play"]),
                to: z.enum(["app_store", "google_play"]),
              })
              .strict(),
          )
          .max(2)
          .optional()
          .describe(
            "Mirror every market from one store to the other. For one market use addKeywords instead.",
          ),
      }),
    },
    async ({
      projectId,
      addKeywords,
      storeProvider,
      storeProviders,
      country,
      lang,
      countries,
      appId,
      removeKeywordIds,
      removeKeywords,
      removeCountries,
      mirrors,
    }) => {
      try {
        const hasAdds = Boolean(addKeywords?.length);
        const hasRemovals = Boolean(
          removeKeywordIds?.length || removeKeywords?.length,
        );
        const hasMirrors = Boolean(mirrors?.length);
        if (!hasAdds && !hasRemovals && !hasMirrors) {
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Supply addKeywords, removeKeywordIds/removeKeywords, or mirrors.",
          );
        }

        if (
          (storeProvider && storeProviders) ||
          (storeProviders &&
            new Set(storeProviders).size !== storeProviders.length)
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Use storeProvider or a list of distinct storeProviders.",
          );
        if (
          (countries && (country || lang)) ||
          (!hasAdds && hasRemovals && removeCountries && (country || countries))
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Use one market scope. Choose country with optional lang, countries, or removeCountries.",
          );
        if (appId && !hasAdds)
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "appId only applies to additions. Use removeKeywordIds from list_keywords to remove a specific row.",
          );
        if (removeCountries && !hasRemovals)
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "removeCountries requires removeKeywordIds or removeKeywords.",
          );
        if (
          hasMirrors &&
          !hasAdds &&
          !hasRemovals &&
          (storeProvider || storeProviders || country || countries || lang)
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Mirrors copy all markets between the specified stores. Use addKeywords to copy selected markets.",
          );
        if (mirrors?.some((m) => m.from === m.to))
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Mirror between two different stores.",
          );
        let resolvedRemoveIds: string[] = [];
        let removedRows: TrackedKeyword[] = [];
        if (removeKeywords?.length || removeKeywordIds?.length) {
          const listing = await client.listKeywords({
            projectId,
            detail: "identities",
          });
          const tracked = (
            Array.isArray(listing?.trackedKeywords)
              ? listing.trackedKeywords
              : Array.isArray(listing?.rows)
                ? listing.rows
                : []
          ) as TrackedKeyword[];
          const { ids, missing } = selectTrackedKeywordIds(tracked, {
            keywords: removeKeywords,
            trackedKeywordIds: removeKeywordIds,
            storeProvider:
              storeProvider ??
              (storeProviders?.length === 1 ? storeProviders[0] : undefined),
            countries: removeCountries ?? (country ? [country] : undefined),
            lang,
            markets: !removeCountries && !country ? countries : undefined,
          });
          if (missing.length) {
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              `Not tracked in this project: ${missing.join(", ")}. Nothing was changed; check list_keywords.`,
            );
          }
          resolvedRemoveIds = ids;
          if (hasAdds) {
            const selected = new Set(ids);
            removedRows = tracked.filter((row) => selected.has(row.id));
          }
        }

        let resolvedTargets: Array<{
          storeProvider: StoreProvider;
          appId?: string | null;
        }> = [];
        let resolvedCountries: Array<{ country: string; lang: string }> = [];

        if (hasAdds) {
          let stores: StoreProvider[] = storeProviders ?? [];
          if (!stores.length) {
            if (storeProvider) {
              stores = [storeProvider];
            } else {
              stores = [await primaryStore(client, projectId)];
            }
          }
          if (removedRows.length) {
            const adding = new Set(addKeywords?.map(normalizeKeyword));
            if (
              removedRows.some(
                (row) =>
                  stores.includes(row.storeProvider) &&
                  adding.has(normalizeKeyword(row.keyword)),
              )
            )
              throw new ToolInputError(
                "INVALID_TOOL_INPUT",
                "Removing a term overrides its addition in every market of the same store. Nothing changed. To move a term, add it in the new market, verify with list_keywords, then remove the old ID.",
              );
          }
          resolvedTargets = stores.map((store) => ({
            storeProvider: store,
            ...(appId ? { appId } : {}),
          }));
          if (countries?.length) {
            resolvedCountries = countries.map((m) => ({
              country: m.country.toLowerCase(),
              lang: marketLanguage(m.lang, m.country),
            }));
          } else {
            const cc = (country ?? "us").toLowerCase();
            resolvedCountries = [
              {
                country: cc,
                lang: lang
                  ? marketLanguage(lang, cc)
                  : defaultLangForCountry(cc),
              },
            ];
          }
        }

        if (hasAdds) {
          const problem = await uncoveredMarkets(
            client,
            projectId,
            resolvedTargets.map((target) => target.storeProvider),
            resolvedCountries.map((market) => market.country),
          );
          if (problem) throw new ToolInputError("INVALID_TOOL_INPUT", problem);
        }
        const count = addKeywords?.length ?? 0;
        if (
          count * resolvedCountries.length > 250 ||
          (count > 50 &&
            (resolvedCountries.length !== 1 ||
              resolvedTargets.length !== 1 ||
              hasRemovals ||
              hasMirrors))
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Use up to 250 keyword-market pairs. Over 50 terms requires one market, one store and no other changes.",
          );
        const result = await client.applyKeywordChanges({
          projectId,
          keywords: addKeywords ?? [],
          countries: resolvedCountries,
          targets: resolvedTargets,
          removeIds: resolvedRemoveIds,
          mirrors: mirrors ?? [],
        });

        return ok(
          {
            ok: result.ok,
            requestedTrackingCount: result.trackedCount,
            removedCount: resolvedRemoveIds.length,
            mirrorRequests: mirrors?.length ?? 0,
          },
          "Saved tracking changes. The requested count includes terms already tracked. Verify each affected store with list_keywords before reporting new additions.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "get_keyword_history",
    {
      title: "Get Keyword History & SERP",
      description:
        "Returns rank history, latest archived SERP snapshot, and top-10 turnover for one tracked keyword (or a competitor appId). History depth depends on plan (30 days Free, 365 days on Pro and Growth). Read-only.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        trackedKeywordId: z
          .string()
          .uuid()
          .describe("Tracked keyword row UUID from list_keywords."),
        storeProvider: storeProviderSchema,
        appId: z
          .string()
          .min(1)
          .max(160)
          .optional()
          .describe(
            "Optional competitor app ID to inspect its rank history for this keyword.",
          ),
        view: z
          .enum(["full", "positions", "turnover"])
          .optional()
          .describe(
            "full (default: rank series + latest SERP + supports competitor appId), positions (rank points only without SERP), or turnover (top-10 churn).",
          ),
        limit: z
          .number()
          .int()
          .min(1)
          .max(250)
          .default(10)
          .describe("Apps from the latest results, best rank first."),
        detail: detailSchema,
      }),
    },
    async ({
      projectId,
      trackedKeywordId,
      storeProvider,
      appId,
      view,
      limit,
      detail,
    }) => {
      try {
        if (appId && view === "turnover")
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Top-10 turnover describes the market. Omit appId, or request full competitor history.",
          );
        const data = await client.getKeywordHistory({
          projectId,
          trackedKeywordId,
          storeProvider,
          appId,
          view: view === "full" || appId ? undefined : view,
        });
        return ok(
          view === "positions"
            ? { points: data.points, days: data.days }
            : Array.isArray(data.ranking)
              ? {
                  ...data,
                  ranking:
                    detail === "full"
                      ? data.ranking.slice(0, limit)
                      : withoutArtwork(data.ranking.slice(0, limit)),
                  rankingTotal: data.ranking.length,
                }
              : data,
          "Fetched keyword history",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "research_keywords",
    {
      title: "Research Keywords",
      description:
        "Research keywords by store, country and language. Modes: 'discover' (ideas scored for this app, by segment), 'ranked' (terms an app already ranks for), 'gap' (terms competitors rank for), 'inspect' (one keyword: scores, difficulty tiers, top apps, related terms), 'relevance' (app fit for up to 200 terms), 'scores' (up to 20 terms), 'suggest', 'typeahead', 'markets' (compare storefronts) and 'translate'. Compact inspect returns the first five apps. Discover filters by score, q and sort before paging.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        ...scoreFilters,
        segment: z
          .enum(["all", "quick_win", "protect", "possible_match", "research"])
          .optional()
          .describe("Discover only. Filter after app-specific scoring."),
        sort: z
          .enum([
            "keyword",
            "relevance",
            "difficulty",
            "popularity",
            "opportunity",
            "rank",
            "observedAt",
          ])
          .optional()
          .describe("Ranked or discover. Observation date only for ranked."),
        dir: z.enum(["asc", "desc"]).optional(),
        detail: z.enum(["compact", "full"]).default("compact"),
        mode: z.enum([
          "inspect",
          "discover",
          "relevance",
          "suggest",
          "gap",
          "ranked",
          "scores",
          "typeahead",
          "markets",
          "translate",
        ]),
        storeProvider: storeProviderSchema,
        country: countrySchema,
        lang: langSchema,
        keyword: z
          .string()
          .min(1)
          .max(100)
          .optional()
          .describe("Required for mode 'inspect'."),
        keywords: z
          .array(z.string().min(1).max(100))
          .min(1)
          .max(200)
          .optional()
          .describe(
            "Required for relevance (max 200), mode 'scores' (max 20) and 'translate' (max 50).",
          ),
        excludeKeywords: z
          .array(z.string().min(1).max(100))
          .max(400)
          .optional()
          .describe("For mode 'suggest': additional keywords to exclude."),
        focus: z
          .string()
          .min(1)
          .max(100)
          .optional()
          .describe("For mode 'discover': focus seed phrase to expand around."),
        q: z
          .string()
          .min(1)
          .max(100)
          .optional()
          .describe(
            "Required for typeahead. Optional keyword filter for discover and ranked.",
          ),
        appId: z
          .string()
          .min(1)
          .max(160)
          .optional()
          .describe(
            "For mode 'ranked': reverse-lookup any competitor app ID (omit for project's app).",
          ),
        fromLang: z
          .string()
          .min(2)
          .max(16)
          .optional()
          .describe(
            "For mode 'translate': source BCP-47 language (defaults to 'en-US').",
          ),
        limit: z.number().int().min(1).max(200).optional(),
        offset: z.number().int().min(0).optional(),
        includeAppDetails: z
          .boolean()
          .optional()
          .describe(
            "For mode 'inspect': set false to defer app metadata hydration on SERP rows (defaults to true).",
          ),
      }),
    },
    async (args) => {
      try {
        const cc = args.country?.toLowerCase();
        if (
          [
            "inspect",
            "discover",
            "gap",
            "ranked",
            "scores",
            "typeahead",
            "relevance",
          ].includes(args.mode)
        ) {
          const country = cc ?? "us";
          args = {
            ...args,
            country,
            lang: args.lang
              ? marketLanguage(args.lang, country)
              : defaultLangForCountry(country),
          };
        } else if (args.mode === "markets" && cc && !args.lang) {
          args = { ...args, lang: defaultLangForCountry(cc) };
        }
        if (args.mode === "ranked" && (args.offset ?? 0) > 1000)
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Ranked offset is limited to 1000. Narrow the search with q.",
          );
        if (
          (args.segment && args.mode !== "discover") ||
          ((args.sort || args.dir) &&
            args.mode !== "ranked" &&
            args.mode !== "discover") ||
          (args.sort === "observedAt" && args.mode !== "ranked") ||
          (args.dir && !args.sort && args.mode === "discover") ||
          (args.q &&
            !["discover", "ranked", "typeahead"].includes(args.mode)) ||
          (args.mode !== "discover" &&
            (args.minPopularity != null ||
              args.minRelevance != null ||
              args.maxDifficulty != null))
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Use score thresholds and segment with discover. Use q with discover, ranked or typeahead. Sort requires discover or ranked. observedAt is ranked only.",
          );
        switch (args.mode) {
          case "relevance": {
            if (!args.keywords?.length)
              throw new ToolInputError(
                "INVALID_TOOL_INPUT",
                "Relevance requires keywords.",
              );
            const data = await client.requestJson<Record<string, unknown>>(
              "/api/v1/intelligence/relevance",
              {
                method: "POST",
                body: {
                  projectId: args.projectId,
                  storeProvider: args.storeProvider,
                  country: args.country?.toLowerCase(),
                  lang: args.lang,
                  keywords: args.keywords,
                },
              },
            );
            return intelligenceReport("relevance", data, args);
          }
          case "inspect": {
            if (!args.keyword) {
              throw new ToolInputError(
                "INVALID_TOOL_INPUT",
                "mode 'inspect' requires keyword.",
              );
            }
            const inspected = await client.inspectKeyword({
              projectId: args.projectId,
              keyword: args.keyword,
              storeProvider: args.storeProvider,
              country: args.country?.toLowerCase(),
              lang: args.lang,
              ...(args.includeAppDetails === false
                ? { appDetails: "deferred" }
                : {}),
            });
            const top = Array.isArray(inspected.top) ? inspected.top : [];
            const start = args.offset ?? 0;
            const apps = top.slice(
              start,
              start + (args.limit ?? (args.detail === "full" ? top.length : 5)),
            );
            const end = start + apps.length;
            return ok(
              {
                ...inspected,
                top:
                  args.detail === "full"
                    ? apps
                    : apps.map((item: Record<string, unknown>) => ({
                        appId: item.appId,
                        rank: item.rank,
                        name: item.name,
                        developer: item.developer,
                        titleMatch: item.titleMatch,
                        rating: item.rating,
                        ratings: item.ratings,
                      })),
                availableApps: top.length,
                offset: start,
                ...(end < top.length ? { nextOffset: end } : {}),
              },
              "Keyword inspection",
            );
          }
          case "discover":
            return intelligenceReport(
              "discover",
              await client.discoverKeywords({
                projectId: args.projectId,
                storeProvider: args.storeProvider,
                country: args.country?.toLowerCase(),
                lang: args.lang,
                limit: 200,
                focus: args.focus,
              }),
              args,
            );
          case "suggest":
            return intelligenceReport(
              "suggest",
              await client.suggestKeywords({
                projectId: args.projectId,
                storeProvider: args.storeProvider,
                country: args.country?.toLowerCase(),
                lang: args.lang,
                excludeKeywords: args.excludeKeywords,
              }),
              args,
            );
          case "gap":
            return intelligenceReport(
              "gap",
              await client.getKeywordGap({
                projectId: args.projectId,
                storeProvider: args.storeProvider,
                country: args.country?.toLowerCase(),
                lang: args.lang ?? defaultLangForCountry(cc ?? "us"),
              }),
              args,
            );
          case "ranked":
            return intelligenceReport(
              "ranked",
              await client.getRankedKeywords({
                projectId: args.projectId,
                storeProvider: args.storeProvider,
                appId: args.appId,
                country: args.country?.toLowerCase(),
                lang: args.lang,
                q: args.q,
                sort: args.sort,
                dir: args.dir,
                limit: Math.max(10, args.limit ?? 25),
                offset: args.offset,
              }),
              args,
            );
          case "scores": {
            if (!args.keywords?.length || args.keywords.length > 20) {
              throw new ToolInputError(
                "INVALID_TOOL_INPUT",
                "mode 'scores' requires 1-20 keywords.",
              );
            }
            return intelligenceReport(
              "scores",
              await client.scoreKeywords({
                projectId: args.projectId,
                keyword: args.keywords,
                storeProvider: args.storeProvider,
                country: args.country?.toLowerCase(),
                lang: args.lang,
              }),
              args,
            );
          }
          case "typeahead": {
            if (!args.q || args.q.trim().length < 2) {
              throw new ToolInputError(
                "INVALID_TOOL_INPUT",
                "mode 'typeahead' requires q with at least 2 characters.",
              );
            }
            return ok(
              await client.getKeywordTypeahead({
                projectId: args.projectId,
                q: args.q.trim(),
                lang: args.lang,
                storeProvider: args.storeProvider,
                country: cc ?? "us",
              }),
              `Fetched tracked and ranked completions for "${args.q}"`,
            );
          }
          case "markets": {
            const overview = await client.getMarketOverview({
              projectId: args.projectId,
              storeProvider: args.storeProvider,
              country: cc,
              lang: args.lang,
            });
            const markets = Array.isArray(overview.markets)
              ? overview.markets
              : [];
            if (args.detail === "full")
              return ok(
                {
                  overview,
                  context: await client.getIntelligenceMarkets({
                    projectId: args.projectId,
                  }),
                },
                "Storefront evidence and drafts",
              );
            return ok(
              {
                store: overview.store,
                markets: markets.map((market: Record<string, unknown>) => ({
                  country: market.country,
                  lang: market.lang,
                  error: market.error,
                  listing: (market.listing as Record<string, unknown>)?.status,
                  summary: market.summary,
                })),
              },
              "Market comparisons use the top three scored non-brand terms. Missing scores and errors are unknown.",
            );
          }
          case "translate": {
            if (!args.keywords?.length || args.keywords.length > 50) {
              throw new ToolInputError(
                "INVALID_TOOL_INPUT",
                "mode 'translate' requires 1-50 keywords.",
              );
            }
            const targetCountry = cc ?? "us";
            const targetLang =
              args.lang ?? defaultLangForCountry(targetCountry);
            return ok(
              await client.translateKeywords({
                projectId: args.projectId,
                storeProvider:
                  args.storeProvider ??
                  (await primaryStore(client, args.projectId)),
                keywords: args.keywords,
                fromLang: args.fromLang ?? "en-US",
                country: targetCountry,
                lang: targetLang,
              }),
              `Localized ${args.keywords.length} keywords for ${targetCountry.toUpperCase()} (${targetLang})`,
            );
          }
        }
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "get_keyword_shortlist",
    {
      title: "Get Keyword Shortlist (Listing Plan)",
      description:
        "Read saved Listing Plan targets. Filter by store, country and language before paging. Omit storeProvider for all stores. Use nextOffset to continue.",
      inputSchema: z.strictObject({
        projectId: z.string().uuid(),
        storeProvider: z.enum(["app_store", "google_play"]).optional(),
        country: countrySchema,
        lang: langSchema,
        limit: z.number().int().min(1).max(100).default(25),
        offset: z.number().int().min(0).default(0),
      }),
    },
    async ({ projectId, storeProvider, country, lang, limit, offset }) => {
      try {
        const data = await client.getKeywordShortlist({ projectId });
        const matches = data.entries.filter(
          (entry: Pick<TrackedKeyword, "country" | "lang" | "storeProvider">) =>
            (!storeProvider || entry.storeProvider === storeProvider) &&
            (!country ||
              entry.country.toLowerCase() === country.toLowerCase()) &&
            (!lang || sameLanguage(lang, entry)),
        );
        return ok(
          {
            ...data,
            entries: matches.slice(offset, offset + limit),
            total: matches.length,
            offset,
            nextOffset:
              offset + limit < matches.length ? offset + limit : undefined,
          },
          "Fetched keyword shortlist",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "update_keyword_shortlist",
    {
      title: "Update Keyword Shortlist",
      description:
        "Saves or removes a keyword in the project's persistent Listing Plan shortlist.",
      inputSchema: z.strictObject({
        projectId: z.string().uuid(),
        action: z.enum(["save", "remove"]),
        storeProvider: storeProviderSchema,
        country: z.string().regex(/^[A-Za-z]{2}$/),
        lang: langSchema,
        keyword: z.string().min(1).max(100),
        source: z
          .enum(["discover", "gap", "ranked", "ai", "listing", "manual"])
          .optional()
          .describe("For action 'save': defaults to 'manual'."),
        popularity: z.number().int().min(0).max(100).nullable().optional(),
        difficulty: z.number().int().min(0).max(100).nullable().optional(),
        opportunity: z.number().int().min(0).max(100).nullable().optional(),
        position: z.number().int().positive().nullable().optional(),
      }),
    },
    async ({
      projectId,
      action,
      storeProvider,
      country,
      lang,
      keyword,
      source,
      popularity,
      difficulty,
      opportunity,
      position,
    }) => {
      try {
        const cc = country.toLowerCase();
        const baseEntry = {
          storeProvider:
            storeProvider ?? (await primaryStore(client, projectId)),
          country: cc,
          lang: resolveLang(lang, cc),
          keyword,
        };
        const body =
          action === "save"
            ? {
                projectId,
                action: "save",
                entry: {
                  ...baseEntry,
                  source: source ?? "manual",
                  popularity: popularity ?? null,
                  difficulty: difficulty ?? null,
                  opportunity: opportunity ?? null,
                  position: position ?? null,
                },
              }
            : { projectId, action: "remove", entry: baseEntry };
        return ok(
          await client.updateKeywordShortlist(body),
          action === "save"
            ? `Saved "${keyword}" to shortlist`
            : `Removed "${keyword}" from shortlist`,
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "get_competitors",
    {
      title: "Get Competitors & Ratings Velocity",
      description:
        "Inspect competitors. Views: 'tracked' (current tracked competitors + limit), 'suggested' (candidates from SERP overlap & niche peers), or 'ratings' (7/30/90-day rating & review growth curves with version markers). Read-only.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        view: z.enum(["tracked", "suggested", "ratings"]).default("tracked"),
        storeProvider: storeProviderSchema,
        country: countrySchema,
        days: z
          .union([
            z.enum(["7", "30", "90"]),
            z.literal(7),
            z.literal(30),
            z.literal(90),
          ])
          .optional()
          .describe(
            "For view 'ratings': lookback window in days (7, 30, or 90; defaults to 30).",
          ),
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .default(10)
          .describe("Suggested apps per page."),
        offset: z.number().int().min(0).default(0),
        detail: detailSchema,
      }),
    },
    async ({
      projectId,
      view,
      storeProvider,
      country,
      days,
      limit,
      offset,
      detail,
    }) => {
      const full = detail === "full";
      try {
        if (view === "suggested") {
          const { suggestions = [], ...data } =
            await client.suggestKeywordCompetitors({
              projectId,
              storeProvider,
            });
          const { page, paging } = pageOf(
            suggestions as Array<Record<string, any>>,
            limit,
            offset,
          );
          return ok(
            {
              ...data,
              ...paging,
              suggestions: full
                ? page
                : page.map(({ app, reason, source, ...row }) => ({
                    appId: app?.storeAppId,
                    name: app?.name,
                    developer: app?.developer,
                    category: app?.category,
                    rating: app?.rating,
                    ratings: app?.ratingCount,
                    reason,
                    source,
                    rankedKeywords: row.rankedKeywords,
                    avgPosition: row.avgPosition,
                    topKeywords: [
                      ...((row.overlap?.keywords ?? []) as Array<{
                        rank: number;
                      }>),
                    ]
                      .sort((a, b) => a.rank - b.rank)
                      .slice(0, 5),
                  })),
            },
            "Suggested competitors",
          );
        }
        if (view === "ratings") {
          const data = await client.getCompetitorRatings({
            projectId,
            storeProvider,
            country: country?.toLowerCase() ?? "us",
            days: days !== undefined ? Number(days) : undefined,
          });
          return ok(
            full || !Array.isArray(data.apps)
              ? data
              : { ...data, apps: data.apps.map(ratingGrowth) },
            "Competitor rating growth. Full detail adds daily readings.",
          );
        }
        const tracked = await client.listKeywordCompetitors({
          projectId,
          storeProvider,
        });
        return ok(
          full ? tracked : withoutArtwork(tracked),
          "Fetched tracked competitors",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "update_competitors",
    {
      title: "Update Tracked Competitors",
      description:
        "Adds, removes, or replaces tracked competitor app IDs for a project and store (subject to plan limits).",
      inputSchema: z.strictObject({
        projectId: z.string().uuid(),
        action: z.enum(["add", "remove", "replace"]),
        appIds: z.array(z.string().trim().min(1).max(255)).min(1).max(50),
        storeProvider: storeProviderSchema,
      }),
    },
    async ({ projectId, action, appIds, storeProvider }) => {
      try {
        const current = await client.listKeywordCompetitors({
          projectId,
          storeProvider,
        });
        const resolvedStore = (current?.storeProvider ??
          storeProvider ??
          "app_store") as StoreProvider;
        const existing = competitorIds(current);
        if (
          !Array.isArray(current?.competitors) ||
          existing.length !== current.competitors.length ||
          (storeProvider && storeProvider !== resolvedStore)
        )
          throw new Error(
            "Could not verify the current competitors for this store. Nothing changed.",
          );
        let next: string[];
        if (action === "replace") {
          next = [...new Set(appIds.map(String))];
        } else if (action === "add") {
          next = [...new Set([...existing, ...appIds.map(String)])];
        } else {
          const unknown = appIds.filter((id) => !existing.includes(String(id)));
          if (unknown.length) {
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              `Not a ${resolvedStore} competitor of this project: ${unknown.join(", ")}. Nothing was changed; check get_competitors.`,
            );
          }
          const toRemove = new Set(appIds.map(String));
          next = existing.filter((id) => !toRemove.has(id));
        }
        if (
          next.length === existing.length &&
          next.every((id, i) => id === existing[i])
        )
          return ok(
            { ...current, action, added: action === "add" ? 0 : undefined },
            "Competitor tracking already matches.",
          );
        const result = await client.replaceKeywordCompetitors({
          projectId,
          appIds: next,
          storeProvider: resolvedStore,
        });
        return ok(
          {
            ...result,
            action,
            added: action === "add" ? next.length - existing.length : undefined,
            removed:
              action === "remove" ? existing.length - next.length : undefined,
          },
          "Updated tracked competitors",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "research_apps",
    {
      title: "Research Apps, Charts & Publishers",
      description:
        "Research apps. Views: 'signals' (compare appIds by ratings, downloads and update evidence), 'catalog' (search app catalog by q), 'niche' (related niche apps from phrases), 'rising' (7d/30d movers by keyword rank gains, rating growth, or chart moves), 'charts' (Top Free/Paid/Grossing by country & genre), 'developer' (publisher portfolio + cross-store links for appId), 'chart_history' (chart rank history for appId). Read-only.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        view: z.enum([
          "catalog",
          "niche",
          "rising",
          "charts",
          "developer",
          "chart_history",
          "signals",
        ]),
        storeProvider: storeProviderSchema,
        country: countrySchema,
        lang: langSchema,
        appIds: z
          .array(
            z
              .string()
              .max(150)
              .regex(/^[\w.]+$/),
          )
          .min(1)
          .max(100)
          .optional()
          .describe(
            "Required for signals. Fetch store reach, ratings, downloads and update evidence where available.",
          ),
        q: z
          .string()
          .min(2)
          .max(100)
          .optional()
          .describe("Required for view 'catalog'."),
        phrases: z
          .string()
          .max(600)
          .optional()
          .describe(
            "Comma-separated niche phrases (required for 'rising', optional for 'niche').",
          ),
        preferred: z
          .string()
          .max(600)
          .optional()
          .describe("Optional preferred phrases for 'niche'."),
        metric: z
          .enum(["keywords", "audience", "charts"])
          .optional()
          .describe(
            "For view 'rising': momentum metric — 'keywords' (rank gains), 'audience' (ratings/review growth), or 'charts' (chart climbs). Defaults to 'keywords'.",
          ),
        days: z
          .union([z.enum(["7", "30"]), z.literal(7), z.literal(30)])
          .optional()
          .describe("Lookback window for 'rising' or 'chart_history'."),
        chart: z
          .enum(["top_free", "top_paid", "top_grossing"])
          .optional()
          .describe("Chart type for 'charts', 'rising', or 'chart_history'."),
        genre: z
          .string()
          .min(1)
          .max(40)
          .optional()
          .describe("Store category/genre ID."),
        appId: z
          .string()
          .min(1)
          .max(150)
          .optional()
          .describe("Required for 'developer' and 'chart_history'."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .default(20)
          .describe("Apps per page."),
        offset: z.number().int().min(0).default(0),
        detail: detailSchema,
      }),
    },
    async (args) => {
      try {
        const cc = args.country?.toLowerCase();
        const present = (data: unknown, message: string) => {
          const list = Array.isArray(data) ? { apps: data } : (data ?? {});
          const { apps, ...rest } = list as Record<string, unknown>;
          const { page, paging } = Array.isArray(apps)
            ? pageOf(apps, args.limit, args.offset)
            : { page: undefined, paging: {} };
          const result = { ...rest, ...paging, ...(page ? { apps: page } : {}) };
          return ok(
            args.detail === "full" ? result : withoutArtwork(result),
            message,
          );
        };
        if (args.view === "charts") {
          return present(
            await client.getStoreCharts({
              projectId: args.projectId,
              storeProvider: args.storeProvider,
              country: cc,
              chart: args.chart,
              genre: args.genre,
            }),
            "Fetched store charts",
          );
        }
        if (args.view === "signals" && !args.appIds?.length)
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "signals requires appIds.",
          );
        const mappedView =
          args.view === "rising"
            ? "momentum"
            : args.view === "chart_history"
              ? "chart"
              : args.view;
        if (mappedView === "catalog" && !args.q) {
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "view 'catalog' requires q (min 2 chars).",
          );
        }
        if (mappedView === "momentum" && !args.phrases) {
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "view 'rising' requires phrases.",
          );
        }
        if (
          (mappedView === "developer" || mappedView === "chart") &&
          !args.appId
        ) {
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            `view '${args.view}' requires appId.`,
          );
        }
        return present(
          await client.researchApps({
            projectId: args.projectId,
            view: mappedView,
            storeProvider: args.storeProvider,
            country: cc,
            lang: args.lang,
            q: args.q,
            apps: args.view === "signals" ? args.appIds?.join("\n") : undefined,
            phrases: args.phrases
              ?.split(",")
              .map((x) => x.trim())
              .join("\n"),
            preferred: args.preferred
              ?.split(",")
              .map((x) => x.trim())
              .join("\n"),
            metric:
              mappedView === "momentum"
                ? (args.metric ?? "keywords")
                : undefined,
            days: args.days && (String(args.days) as "7" | "30"),
            chart: args.chart,
            genre: args.genre,
            appId: args.appId,
          }),
          `Fetched app research (${args.view})`,
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "inspect_store_listing",
    {
      title: "Inspect Live Store Listing & History",
      description:
        "Inspect live storefront metadata and listing change history. Views: 'live_markets' (published text for all tracked markets), 'coverage' (live storefront snapshot and optional published comparison), 'history' (historical title, subtitle, description, icon and screenshot versions for own app or any competitor appId). Read-only.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        view: z
          .enum(["coverage", "history", "live_markets"])
          .default("coverage"),
        storeProvider: storeProviderSchema,
        country: countrySchema,
        lang: langSchema,
        appId: z
          .string()
          .min(1)
          .max(160)
          .optional()
          .describe(
            "For view 'history': inspect a competitor app ID (omit for project's app).",
          ),
        includeComparison: z
          .boolean()
          .optional()
          .describe(
            "For view 'coverage': compare against published App Store Connect metadata.",
          ),
      }),
    },
    async ({
      projectId,
      view,
      storeProvider,
      country,
      lang,
      appId,
      includeComparison,
    }) => {
      try {
        const cc = country?.toLowerCase();
        if (view === "live_markets")
          return ok(
            await client.requestJson("/api/v1/intelligence/live-listings", {
              query: { projectId },
            }),
            "Published text across tracked markets",
          );
        if (view === "history") {
          return ok(
            await client.getListingHistory({
              projectId,
              storeProvider,
              appId,
              country: cc ?? "us",
              lang: resolveLang(lang, cc ?? "us"),
            }),
            "Fetched store listing history",
          );
        }
        return ok(
          await client.getListingCoverage({
            projectId,
            storeProvider,
            country: cc ?? "us",
            lang: resolveLang(lang, cc ?? "us"),
            ...(includeComparison ? { comparison: "1" } : {}),
          }),
          "Fetched live store listing coverage",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "revise_store_listing",
    {
      title: "Revise Store Listing (Two-Step)",
      description:
        "Two-step listing optimization: action 'preview' proposes keyword-targeted metadata edits and returns a signed token without modifying saved copy. Targets must be tracked in this market and not yet covered by the draft (omit keywords to pick the best ones); action 'save' commits that token as a new forked asoCopy variant (preserving the active variant).",
      inputSchema: z.strictObject({
        projectId: z.string().uuid(),
        action: z.enum(["preview", "save"]),
        variantId: z
          .string()
          .uuid()
          .optional()
          .describe(
            "Required for action 'preview': source asoCopy variant ID.",
          ),
        storeProvider: z
          .enum(["app_store", "google_play"])
          .optional()
          .describe("Required for action 'preview'."),
        country: countrySchema,
        language: z
          .string()
          .min(2)
          .max(16)
          .optional()
          .describe("Required for action 'preview', e.g. en-US."),
        keywords: z
          .array(z.string().min(1).max(200))
          .min(1)
          .max(5)
          .optional()
          .describe(
            "Optional target keywords to weave into the proposed revision.",
          ),
        keywordField: z
          .string()
          .max(100)
          .optional()
          .describe("Optional reviewed App Store keyword field on save only."),
        token: z
          .string()
          .min(1)
          .max(32_000)
          .optional()
          .describe(
            "Required for action 'save': signed token returned by action 'preview'.",
          ),
      }),
    },
    async ({
      projectId,
      action,
      variantId,
      storeProvider,
      country,
      language,
      keywords,
      token,
      keywordField,
    }) => {
      try {
        if (
          action === "save" &&
          (keywords || variantId || storeProvider || country || language)
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Use the preview token alone to save. Only keywordField can be changed on save. Preview again to change the market or targets.",
          );
        if (action === "preview") {
          if (token !== undefined)
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              "Tokens apply only to save. Omit token for a fresh preview.",
            );
          if (keywordField !== undefined)
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              "keywordField applies to save only.",
            );
          if (!variantId || !storeProvider || !country || !language) {
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              "action 'preview' requires variantId, storeProvider, country, and language.",
            );
          }
          const { fields, targets, coverage, review, token: saveToken, ...rest } =
            await client.previewListingRevision({
              projectId,
              variantId,
              storeProvider,
              country: country.toLowerCase(),
              language,
              keywords,
            });
          return ok(
            {
              fields,
              targets,
              coverage,
              ...rest,
              ...(review
                ? {
                    keywordIdeas: (
                      (review.suggestions ?? []) as Array<{ keyword: string }>
                    )
                      .slice(0, 10)
                      .map((idea) => idea.keyword),
                  }
                : {}),
              token: saveToken,
            },
            "Proposed edits. Nothing is saved until you save this token.",
          );
        }
        if (!token) {
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "action 'save' requires the signed token returned by action 'preview'.",
          );
        }
        return ok(
          await client.saveListingRevision({
            projectId,
            token,
            keywords: keywordField,
          }),
          "Saved store listing revision as a new variant",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "get_aso_impact",
    {
      title: "Get ASO Impact & Store Performance",
      description:
        "Inspect ASO impact. Views: 'release_impact' (App Store or recorded Google Play releases, defaulting to the project's primary store), 'listing_update' (tracked ranks around live copy changes) or 'store_performance' (owner-only App Store Connect and Google Play traffic, download and install reports). Read-only.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        lang: langSchema.describe(
          "For listing_update, compare tracked ranks before and after the latest live copy change, plus recent competitor edits.",
        ),
        view: z
          .enum(["release_impact", "store_performance", "listing_update"])
          .default("release_impact"),
        storeProvider: storeProviderSchema,
        country: z
          .string()
          .min(2)
          .max(16)
          .optional()
          .describe(
            "Two-letter country code, or 'worldwide' for store_performance.",
          ),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe("Keyword rows per listing_update page, default 25."),
        offset: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("First keyword row for listing_update."),
        version: z
          .string()
          .trim()
          .min(1)
          .max(50)
          .optional()
          .describe(
            "For release_impact, a numeric App Store version or a recorded Play release name.",
          ),
        source: z
          .enum(["all", "search", "browse", "referrals"])
          .optional()
          .describe("For view 'store_performance': traffic source filter."),
        end: z
          .string()
          .max(20)
          .optional()
          .describe("For view 'store_performance': end date YYYY-MM-DD."),
        detail: z
          .enum(["compact", "full"])
          .default("compact")
          .describe(
            "For store_performance, compact totals include reported-day counts. Full adds daily values.",
          ),
        length: z
          .union([z.literal(28), z.literal(90), z.literal(365)])
          .optional()
          .describe("For view 'store_performance': window length in days."),
      }),
    },
    async ({
      projectId,
      view,
      storeProvider,
      country,
      version,
      limit,
      offset,
      lang,
      source,
      end,
      length,
      detail,
    }) => {
      try {
        if (
          view !== "store_performance" &&
          country &&
          !/^[a-z]{2}$/i.test(country)
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Select a single country for listing or release changes.",
          );
        if (view === "listing_update") {
          const cc = country?.toLowerCase() ?? "us";
          const query = {
            projectId,
            storeProvider,
            country: cc,
            lang: lang ? marketLanguage(lang, cc) : defaultLangForCountry(cc),
          };
          return intelligenceReport(
            "listing_update",
            await client.requestJson<Record<string, unknown>>(
              "/api/v1/intelligence/listing-update",
              { query },
            ),
            { ...query, limit, offset },
          );
        }
        if (view === "store_performance") {
          const scope = {
            storeProvider:
              storeProvider ?? (await primaryStore(client, projectId)),
            country: country?.toLowerCase() ?? "worldwide",
            source: source ?? ("all" as const),
          };
          return performanceReport(
            await client.getStorePerformance({
              projectId,
              ...scope,
              end,
              length,
            }),
            scope,
            detail === "full",
          );
        }
        const releaseStore =
          storeProvider ?? (await primaryStore(client, projectId));
        if (releaseStore === "google_play") {
          if (version && !/^[a-z0-9][a-z0-9. _+-]{0,49}$/i.test(version))
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              "Use a recorded Google Play release name from get_aso_impact.",
            );
          return ok(
            await client.requestJson(
              "/api/v1/intelligence/store-performance/play-releases",
              {
                query: {
                  projectId,
                  country: country?.toLowerCase() ?? "us",
                  version,
                },
              },
            ),
            "Google Play release records",
          );
        }
        if (
          version &&
          (version.length > 32 || !/^\d+(\.\d+){0,3}$/.test(version))
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Use a numeric App Store version or specify google_play for Play releases.",
          );
        const release = {
          projectId,
          storeProvider: releaseStore,
          country: country?.toLowerCase() ?? "us",
        };
        try {
          return ok(
            await client.getReleaseImpact({ ...release, version }),
            "Fetched ASO release impact",
          );
        } catch (error) {
          if (
            !version ||
            !(error instanceof AppLaunchFlowApiError) ||
            error.status !== 404
          )
            throw error;
          const { releases = [] } = await client.getReleaseImpact(release);
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            `Version ${version} is not in the release history. Known versions: ${
              (releases as Array<{ version: string }>)
                .slice(0, 12)
                .map((entry) => entry.version)
                .join(", ") || "none"
            }.`,
          );
        }
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "get_keyword_alerts",
    {
      title: "Get Keyword Alert Settings",
      description:
        "Returns rank-change alert settings (enabled, threshold, notifyTop10, rankWindow, competitorAlerts, weeklyDigest). Read-only.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        storeProvider: storeProviderSchema,
      }),
    },
    async ({ projectId, storeProvider }) => {
      try {
        return ok(
          await client.getKeywordAlerts({ projectId, storeProvider }),
          "Fetched keyword alert settings",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "update_keyword_alerts",
    {
      title: "Update Keyword Alert Settings",
      description:
        "Updates shared rank alerts and digest preferences across BOTH stores. Omitted threshold and top-10 preferences are preserved.",
      inputSchema: z.strictObject({
        projectId: z.string().uuid(),
        storeProvider: storeProviderSchema,
        enabled: z.boolean(),
        threshold: z.number().int().min(1).max(100).optional(),
        notifyTop10: z.boolean().optional(),
        rankWindow: z.number().int().min(1).max(1000).nullable().optional(),
        competitorAlerts: z.boolean().optional(),
        weeklyDigest: z.boolean().optional(),
      }),
    },
    async ({
      projectId,
      storeProvider,
      enabled,
      threshold,
      notifyTop10,
      rankWindow,
      competitorAlerts,
      weeklyDigest,
    }) => {
      try {
        if (threshold === undefined || notifyTop10 === undefined) {
          const existing = await client.getKeywordAlerts({
            projectId,
            storeProvider,
          });
          if (
            typeof existing?.alert?.threshold !== "number" ||
            typeof existing?.alert?.notifyTop10 !== "boolean"
          )
            throw new Error(
              "Unable to read existing alert preferences. No change was made.",
            );
          threshold ??= existing.alert.threshold;
          notifyTop10 ??= existing.alert.notifyTop10;
        }
        return ok(
          await client.updateKeywordAlerts({
            projectId,
            storeProvider,
            enabled,
            threshold,
            notifyTop10,
            rankWindow,
            competitorAlerts,
            weeklyDigest,
          }),
          "Updated keyword alert settings",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
}
