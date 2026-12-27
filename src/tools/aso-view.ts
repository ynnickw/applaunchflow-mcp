import { marketLanguage, sameLanguage } from "./intelligence-locale.js";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  AppLaunchFlowApiError,
  type AppLaunchFlowClient,
} from "../client/api.js";
import { ToolInputError } from "../telemetry.js";
import { packCatalogPayload } from "../ui/catalog-payload.js";
import {
  pickerToolMeta,
  registerPickerResource,
} from "../ui/picker-resource.js";
import { versionWidgetResourceUri } from "../ui/widget-metadata.js";
import { readUntilRanked } from "./intelligence-reads.js";
import { fail, ok } from "./utils.js";

const uri = versionWidgetResourceUri(
  "ui://applaunchflow/intelligence-view-v1.html",
);

type StoreProvider = "app_store" | "google_play";
type Query = Record<string, string>;
type Row = Record<string, unknown>;
type Answer = { status: number; body: unknown };

const READS = [
  "keywords",
  "keywords/history",
  "relevance",
  "gap",
  "inspect",
  "listing-coverage",
  "listing-update",
  "release-impact",
  "store-performance",
  "store-performance/play-releases",
  "app",
] as const;
type Read = (typeof READS)[number];
type Entry = Answer & { resource: Read; query: Query; keywords?: string[] };

const LINKS = {
  tracked: {},
  discover: { tab: "discover" },
  competitors: { tab: "discover", discoverView: "gaps" },
  keyword: { tab: "explorer" },
  listing: { tab: "metadata" },
  impact: { tab: "analytics" },
};

const keywordKey = (keyword: string) =>
  keyword.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

const bodyRows = (answer: Answer) =>
  ((answer.status === 200 && (answer.body as Row | null)?.rows) || []) as Row[];

const DAY_MS = 86_400_000;
const shiftDay = (day: string, days: number) =>
  new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);

export function releaseReportEnd(release: string, now: Date) {
  return release < shiftDay(now.toISOString().slice(0, 10), -20)
    ? shiftDay(release, 7)
    : undefined;
}

const METRICS = [
  "impressions",
  "pageViews",
  "visitors",
  "acquisitions",
  "downloads",
  "installs",
];

export function releaseComparison(days: Row[], release: string) {
  const byDay = new Map(days.map((day) => [String(day.date), day]));
  const window = (metric: string, first: number) => {
    const values = Array.from(
      { length: 7 },
      (_, index) => byDay.get(shiftDay(release, first + index))?.[metric],
    ).filter((value) => typeof value === "number");
    return {
      total:
        values.length === 7
          ? values.reduce((sum, value) => sum + value, 0)
          : null,
      reportedDays: values.length,
    };
  };
  const metrics = METRICS.filter((metric) =>
    days.some((day) => day[metric] != null),
  ).map((metric) => ({
    metric,
    before: window(metric, -7),
    after: window(metric, 1),
  }));
  return {
    before: [shiftDay(release, -7), shiftDay(release, -1)],
    after: [shiftDay(release, 1), shiftDay(release, 7)],
    metrics,
    ...(metrics.some(
      ({ before, after }) => before.total === null || after.total === null,
    )
      ? {
          note: "The card shows a dash for periods without all seven reported days.",
        }
      : {}),
  };
}

function requireAnswer(answer: Answer, fallback: string) {
  if (answer.status !== 200)
    throw new AppLaunchFlowApiError(
      String((answer.body as Row | null)?.error ?? fallback),
      answer.status,
      answer.body,
    );
}

function busiestMarket(rows: Row[]) {
  const counts = new Map<
    string,
    { country: string; lang: string; n: number }
  >();
  for (const row of rows) {
    if (typeof row.country !== "string" || typeof row.lang !== "string")
      continue;
    const key = `${row.country}|${row.lang}`;
    const entry = counts.get(key) ?? {
      country: row.country,
      lang: row.lang,
      n: 0,
    };
    entry.n++;
    counts.set(key, entry);
  }
  return [...counts.values()].sort(
    (a, b) => b.n - a.n || a.country.localeCompare(b.country),
  )[0];
}

const httpsUrl = (value: unknown) =>
  typeof value === "string" && /^https:\/\//.test(value) ? value : undefined;

export function registerAsoView(
  server: McpServer,
  client: AppLaunchFlowClient,
  helpers: { defaultLangForCountry: (country: string) => string },
) {
  registerPickerResource(server, client, {
    name: "intelligence-view",
    uri,
    assetFilename: "intelligence-view.html",
    assetPrefix: "intelligence-view",
    description:
      "One ASO result for this project: keywords, one keyword, listing changes or release impact. Read-only.",
  });

  const read = async (
    resource: Read,
    query: Query,
    keywords?: string[],
  ): Promise<Entry> => {
    const request = { resource, query, ...(keywords ? { keywords } : {}) };
    try {
      const path =
        resource === "app"
          ? "/api/v1/store/lookup"
          : `/api/v1/intelligence/${resource}`;
      const body = await client.requestJson<unknown>(
        path,
        keywords ? { method: "POST", body: { ...query, keywords } } : { query },
      );
      return { ...request, status: 200, body };
    } catch (error) {
      if (!(error instanceof AppLaunchFlowApiError)) throw error;
      return {
        ...request,
        status: error.status,
        body: {
          error: error.message,
          ...(error.body?.error?.code ? { code: error.body.error.code } : {}),
        },
      };
    }
  };

  async function readTracked(query: Query, needed: Set<string> | null) {
    let entry!: Entry;
    await readUntilRanked(
      async () => {
        const next = await read("keywords", query);
        if (next.status === 200 || !entry) entry = next;
        return { rows: bodyRows(next) };
      },
      (row) => needed?.has(keywordKey(String(row.keyword))) ?? false,
    );
    return entry;
  }

  async function keywordEntries(
    market: Query,
    tracked: Entry,
    keywords: string[],
    competitors: boolean,
  ) {
    const { projectId, storeProvider, country, lang } = market;
    const picked = new Set(keywords.map(keywordKey));
    const isPicked = (row: Row) => picked.has(keywordKey(String(row.keyword)));
    const rows = bodyRows(tracked).filter(
      (row) => row.country === country && row.lang === lang && isPicked(row),
    );
    const single = picked.size === 1 && !competitors;
    const [relevance, gap, inspect, history] = await Promise.all([
      read("relevance", market, [...picked].sort()),
      competitors ? read("gap", market) : null,
      single ? read("inspect", { ...market, keyword: keywords[0] }) : null,
      single && rows[0]
        ? read("keywords/history", {
            projectId,
            storeProvider,
            trackedKeywordId: String(rows[0].id),
          })
        : null,
    ]);
    if (gap) requireAnswer(gap, "Competitor ranks are unavailable.");
    if (!rows.length && !gap)
      requireAnswer(inspect ?? relevance, "Keyword scores are unavailable.");
    const known = new Set(
      [...rows, ...bodyRows(relevance), ...(gap ? bodyRows(gap) : [])].map(
        (row) => keywordKey(String(row.keyword)),
      ),
    );
    const unscored = single
      ? []
      : keywords.filter((keyword) => !known.has(keywordKey(keyword)));
    return {
      entries: [
        { ...tracked, body: { rows } },
        relevance,
        ...(gap
          ? [
              {
                ...gap,
                body: {
                  ...(gap.body as Row),
                  rows: bodyRows(gap).filter(isPicked),
                },
              },
            ]
          : []),
        ...(inspect ? [inspect] : []),
        ...(history ? [history] : []),
      ] as Entry[],
      link: single
        ? { ...LINKS.keyword, inspectKeyword: keywords[0] }
        : competitors
          ? LINKS.competitors
          : rows.length
            ? LINKS.tracked
            : LINKS.discover,
      shown: {
        keywords: picked.size,
        ...(gap
          ? {
              competitors: Math.min(
                3,
                (((gap.body as Row | null)?.competitors ?? []) as unknown[])
                  .length,
              ),
            }
          : {}),
        ...(unscored.length ? { withoutScores: unscored } : {}),
      },
    };
  }

  async function listingEntries(market: Query, tracked: Entry) {
    const rows = bodyRows(tracked).filter(
      (row) => row.country === market.country && row.lang === market.lang,
    );
    const published = await read("listing-coverage", {
      ...market,
      comparison: "1",
    });
    return {
      entries: [
        {
          ...tracked,
          body: {
            rows: rows.map(({ keyword, country, lang }) => ({
              keyword,
              country,
              lang,
            })),
          },
        },
        published,
      ],
      link: LINKS.listing,
      shown: {
        comparedWithPublished:
          published.status === 200 &&
          Boolean((published.body as Row | null)?.published),
      },
    };
  }

  async function impactEntries(
    market: Query,
    worldwide: boolean,
    version?: string,
  ) {
    const { projectId, storeProvider, country, lang } = market;
    const history = await read(
      storeProvider === "google_play"
        ? "store-performance/play-releases"
        : "release-impact",
      { projectId, country },
    );
    if (version) requireAnswer(history, "Release history is unavailable.");
    const releases = ((history.status === 200 &&
      (history.body as Row | null)?.releases) ||
      []) as Array<{ version: string; date: string }>;
    const release =
      releases.find((entry) => entry.version === version) ?? releases[0];
    if (version && release?.version !== version)
      throw new ToolInputError(
        "INVALID_TOOL_INPUT",
        `Version ${version} is not in the release history. Known versions: ${releases
          .slice(0, 12)
          .map((entry) => entry.version)
          .join(", ") || "none"}.`,
      );
    const end = release && releaseReportEnd(release.date, new Date());
    const report = await read("store-performance", {
      projectId,
      storeProvider,
      country: worldwide ? "worldwide" : country,
      source: "all",
      length: "28",
      ...(end ? { end } : {}),
    });
    const performance = report.body as {
      status?: string;
      days?: unknown[];
    } | null;
    const ready =
      report.status === 200 &&
      performance?.status === "ready" &&
      Boolean(performance.days?.length);
    if (ready && release)
      return {
        entries: [history, report],
        link: LINKS.impact,
        shown: {
          shows: "release_traffic",
          version: release.version,
          worldwide,
          comparison: releaseComparison(
            performance?.days as Row[],
            release.date,
          ),
        },
      };
    if (version || ready) {
      requireAnswer(report, "ASO Impact is unavailable.");
      return {
        entries: [history, report],
        link: LINKS.impact,
        shown: ready
          ? { shows: "traffic", worldwide }
          : {
              shows: "nothing",
              version,
              reason:
                performance?.status === "ready"
                  ? "no_reports"
                  : (performance?.status ?? "no_reports"),
            },
      };
    }
    const update = await read("listing-update", {
      projectId,
      storeProvider,
      country,
      lang,
    });
    const hasUpdate =
      update.status === 200 && Boolean((update.body as Row | null)?.update);
    if (!hasUpdate) requireAnswer(report, "ASO Impact is unavailable.");
    return {
      entries: [history, report, update],
      link: LINKS.impact,
      shown: hasUpdate
        ? { shows: "rank_changes", worldwide: false }
        : {
            shows: "nothing",
            reason:
              performance?.status === "ready"
                ? "no_reports"
                : (performance?.status ?? "no_reports"),
          },
    };
  }

  server.registerTool(
    "show_aso_view",
    {
      title: "Show ASO View",
      _meta: pickerToolMeta(uri),
      description:
        "Shows the user one small card with the result of ASO work. Call it once per answer, after the research, never per lookup. Views: 'keywords' lists the keywords you picked, in your order, with scores and ranks (set competitors to compare ranks, pass one keyword to show its details). 'listing' compares new store text with the published text. 'impact' shows what changed after a release. The card shows the numbers, so use your reply to explain them. Read-only. Returns what is on screen, not the data.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        view: z.enum(["keywords", "listing", "impact"]),
        storeProvider: z
          .enum(["app_store", "google_play"])
          .optional()
          .describe("Defaults to the project's primary store."),
        country: z
          .string()
          .regex(/^[A-Za-z]{2}$/)
          .optional()
          .describe(
            "Defaults to the busiest tracked market. Omit for worldwide impact with US release dates.",
          ),
        lang: z.string().min(2).max(16).optional(),
        title: z
          .string()
          .trim()
          .min(1)
          .max(60)
          .optional()
          .describe("Short heading, such as 'Keywords to target'."),
        keywords: z
          .array(z.string().trim().min(1).max(100))
          .min(1)
          .max(25)
          .optional()
          .describe("For 'keywords'. Best first, usually 5 to 10."),
        competitors: z
          .boolean()
          .optional()
          .describe(
            "For 'keywords'. Compare up to three rivals, even for a single keyword.",
          ),
        listing: z
          .object({
            title: z.string().trim().min(1).max(200),
            subtitle: z
              .string()
              .trim()
              .min(1)
              .max(200)
              .describe("Google Play short description."),
            keywords: z
              .string()
              .trim()
              .min(1)
              .max(400)
              .describe("App Store keyword field."),
            description: z.string().trim().min(1).max(4000),
          })
          .partial()
          .optional()
          .describe("For 'listing'. Only the fields you changed."),
        version: z
          .string()
          .trim()
          .min(1)
          .max(50)
          .optional()
          .describe("For 'impact'. Defaults to the latest release."),
      }),
    },
    async ({ projectId, view, country, lang, title, ...args }) => {
      try {
        const keywords = [
          ...new Map(
            args.keywords?.map((keyword) => [keywordKey(keyword), keyword]),
          ).values(),
        ];
        const listing = { ...args.listing };
        const mismatch = (
          [
            ["keywords", args.keywords || args.competitors],
            ["listing", args.listing],
            ["impact", args.version],
          ] as const
        ).find(([owner, value]) => owner !== view && value);
        if (mismatch)
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            `These fields belong to view '${mismatch[0]}'.`,
          );
        if (view === "keywords" && !keywords.length)
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Pass the keywords to show. Pick them with list_keywords or research_keywords first.",
          );
        const state = await client.getProject(projectId);
        const project = (state?.project ?? state ?? {}) as Row;
        const metadata = (project.metadata ?? {}) as Row;
        const storeProvider: StoreProvider =
          args.storeProvider ??
          (metadata.primaryStoreProvider as StoreProvider | undefined) ??
          (metadata.googlePlayPackageName && !metadata.appleAppId
            ? "google_play"
            : "app_store");
        if (storeProvider === "google_play") delete listing.keywords;
        if (view === "listing" && !Object.keys(listing).length)
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            storeProvider === "google_play"
              ? "Pass the changed title, subtitle or description. Google Play has no keyword field."
              : "Pass the changed title, subtitle, keywords or description.",
          );
        const worldwide = view === "impact" && !country;
        const cc = worldwide ? "us" : country?.toLowerCase();
        const tracked =
          view === "impact"
            ? undefined
            : await readTracked(
                { projectId, storeProvider },
                view === "keywords" ? new Set(keywords.map(keywordKey)) : null,
              );
        if (tracked) requireAnswer(tracked, "ASO data is unavailable.");
        const preferred = busiestMarket(
          (tracked ? bodyRows(tracked) : []).filter(
            (row) =>
              (!cc || row.country === cc) &&
              (!lang ||
                (typeof row.lang === "string" &&
                  typeof row.country === "string" &&
                  sameLanguage(lang, {
                    lang: row.lang,
                    country: row.country,
                  }))),
          ),
        );
        const storefront = cc ?? preferred?.country ?? "us";
        const market = {
          country: storefront,
          lang:
            preferred?.lang ??
            (lang
              ? marketLanguage(lang, storefront)
              : helpers.defaultLangForCountry(storefront)),
        };
        const scope = {
          projectId,
          storeProvider,
          country: market.country,
          lang: market.lang,
        };
        const { entries, link, shown } =
          view === "keywords"
            ? await keywordEntries(
                scope,
                tracked!,
                keywords,
                args.competitors ?? false,
              )
            : view === "listing"
              ? await listingEntries(scope, tracked!)
              : await impactEntries(scope, worldwide, args.version);
        const dashboard = new URL("/intelligence", client.credentials.baseUrl);
        dashboard.search = new URLSearchParams({
          projectId,
          ...link,
          store: storeProvider,
          ...(worldwide && "shows" in shown && shown.shows !== "rank_changes"
            ? {}
            : { market: `${scope.country}:${scope.lang}` }),
        }).toString();
        return {
          ...ok(
            {
              view,
              storeProvider,
              country: scope.country,
              lang: scope.lang,
              ...shown,
              dashboardUrl: dashboard.href,
            },
            "Showing the result",
          ),
          _meta: {
            intelligenceView: {
              ...scope,
              view,
              title,
              ...(view === "keywords"
                ? { keywords, competitors: args.competitors }
                : {}),
              ...(view === "listing" ? { listing } : {}),
              ...(view === "impact"
                ? { version: args.version, worldwide }
                : {}),
              dashboardUrl: dashboard.href,
              project: {
                name: String(metadata.appName ?? project.name ?? "Your app"),
                iconUrl: httpsUrl(metadata.logoUrl),
              },
            },
            intelligencePreload: packCatalogPayload({ entries }),
          },
        };
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "load_aso_view",
    {
      title: "Load ASO View Data",
      description:
        "App-only: reads the next piece of data for an ASO card that is already open, such as the details of one keyword. Never changes tracking, plans or listings and never starts an analysis.",
      inputSchema: z
        .object({
          projectId: z.string().uuid(),
          resource: z.enum(READS),
          query: z.record(z.string().max(40), z.string().max(400)).default({}),
          keywords: z
            .array(z.string().min(1).max(100))
            .min(1)
            .max(25)
            .optional(),
        })
        .strict(),
      _meta: {
        ui: { visibility: ["app"] },
        "openai/widgetAccessible": true,
        "openai/visibility": "private",
      },
    },
    async ({ projectId, resource, query, keywords }) => {
      try {
        if ((resource === "relevance") !== Boolean(keywords))
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Pass keywords with resource 'relevance' only.",
          );
        const scoped = { ...query, projectId };
        const { status, body } = await read(resource, scoped, keywords);
        return {
          ...ok({ projectId, resource, status }, "ASO view data"),
          _meta: { intelligenceResponse: packCatalogPayload({ status, body }) },
        };
      } catch (error) {
        return fail(error);
      }
    },
  );
}
