import { sameLanguage } from "./intelligence-locale.js";
import { withoutArtwork } from "./intelligence-reads.js";
import { ok } from "./utils.js";

type Row = Record<string, unknown>;
type Options = {
  projectId: string;
  country?: string;
  lang?: string;
  storeProvider?: string;
  limit?: number;
  offset?: number;
  view?: string;
  segment?: string;
  q?: string;
  sort?: string;
  dir?: "asc" | "desc";
  minRelevance?: number;
  minPopularity?: number;
  maxDifficulty?: number;
  detail?: string;
  appId?: string;
};
const titles = {
  tracked: "Tracked rankings",
  discover: "Keyword opportunities",
  ranked: "Ranking keywords",
  gap: "Competitor gaps",
  relevance: "App relevance",
  listing_update: "Listing change impact",
  insights: "App insights",
  setup: "Tracking suggestions",
  scores: "Keyword scores",
  suggest: "Keyword ideas",
};
type Kind = keyof typeof titles;
const pick = (row: Row, fields: string) =>
  Object.fromEntries(
    fields
      .split(" ")
      .filter((key) => row[key] !== undefined)
      .map((key) => [key, row[key]]),
  );
function compact(row: Row) {
  const fields = pick(
    row,
    "id keyword storeEvidence rankRecovery source storeProvider country lang rank position appRank ownRank rankStatus delta7d delta30d latestScrapedAt observedAt searchResults traffic popularity popularityRange difficulty difficultyRange opportunity relevance tracked action reason advice intent fitReview fitUncertain brand keywordBrand offTopic inListing coverage sources bucket bestCompetitor competitorPositions sharedCompetitors related before now checkedAt rankSource rankObservedAt peerCount",
  );
  if (row.fit && typeof row.fit === "object")
    Object.assign(
      fields,
      pick(
        row.fit as Row,
        "relevance fitReview fitUncertain inListing coverage intent related sharedCompetitors",
      ),
    );
  const { position, appRank, traffic, storeEvidence, searchResults, ...rest } =
    fields as Row;
  const rank = position !== undefined ? position : (rest.rank ?? appRank);
  const popularity = rest.popularity ?? traffic;
  return {
    ...rest,
    ...(rank !== undefined ? { rank } : {}),
    ...(popularity !== undefined ? { popularity } : {}),
    ...(rank == null && searchResults ? { searchResults } : {}),
    ...((storeEvidence as Row)?.match
      ? { autocomplete: pick((storeEvidence as Row).match as Row, "prefix position") }
      : {}),
  };
}
const fitOf = (row: Row) =>
  row.relevance !== undefined ? row.relevance : (row.fit as Row)?.relevance;
function queryRows(rows: Row[], args: Options) {
  const q = args.q?.trim().toLowerCase();
  const { minRelevance, minPopularity, maxDifficulty, sort } = args;
  const filtered = rows.filter((row) => {
    if (q && !String(row.keyword).toLowerCase().includes(q)) return false;
    const fit = fitOf(row);
    const demand = row.popularity ?? row.traffic;
    if (minRelevance != null && (typeof fit !== "number" || fit < minRelevance))
      return false;
    if (
      minPopularity != null &&
      (typeof demand !== "number" || demand < minPopularity)
    )
      return false;
    if (
      maxDifficulty != null &&
      (typeof row.difficulty !== "number" || row.difficulty > maxDifficulty)
    )
      return false;
    return true;
  });
  if (!sort) return filtered;
  const dir =
    args.dir ??
    (["rank", "keyword", "difficulty"].includes(sort) ? "asc" : "desc");
  const value = (row: Row) => {
    switch (sort) {
      case "rank":
        return row.position ?? row.rank ?? row.appRank;
      case "observedAt":
        return row.latestScrapedAt ?? row.observedAt;
      case "relevance":
        return fitOf(row);
      case "popularity":
        return row.popularity ?? row.traffic;
      default:
        return row[sort];
    }
  };
  return filtered.sort((a, b) => {
    const l = value(a),
      r = value(b);
    if (l == null || r == null) return Number(l == null) - Number(r == null);
    const difference =
      typeof l === "number" && typeof r === "number"
        ? l - r
        : String(l).localeCompare(String(r));
    return dir === "asc" ? difference : -difference;
  });
}
function matches(row: Row, args: Options) {
  if (
    (args.country && row.country !== args.country.toLowerCase()) ||
    (args.lang &&
      (typeof row.lang !== "string" ||
        typeof row.country !== "string" ||
        !sameLanguage(args.lang, { lang: row.lang, country: row.country })))
  )
    return false;
  const known = row.rankStatus === "ranked" && typeof row.position === "number";
  switch (args.view) {
    case "movers":
      return known && typeof row.delta7d === "number" && row.delta7d !== 0;
    case "declines":
      return known && typeof row.delta7d === "number" && row.delta7d < 0;
    case "top_10":
      return known && Number(row.position) <= 10;
    case "unobserved":
      return !known && row.rankStatus !== "not_ranked";
    default:
      return true;
  }
}
const UNSCORED =
  "App relevance is not available for these terms right now, so relevance filters and quick wins cannot be applied. Judge fit from intent and the top apps, or try again later.";
function guidance(
  kind: Kind,
  data: Row,
  rows: Row[],
  args: Options,
  { unscored, pending }: { unscored: boolean; pending: number },
) {
  if (data.covered === false)
    return "This market is outside current coverage. Check research_keywords mode markets before drawing conclusions.";
  if (kind === "gap" && data.hasCompetitors === false)
    return "No competitors selected. Check get_competitors before interpreting gaps.";
  if (kind === "gap" && data.relevanceChecked === false)
    return "App relevance is unverified. Check candidate fit before targeting these terms.";
  if (kind === "insights") {
    if (data.state === "ready" && data.listingChanged)
      return "The listing changed after this analysis. Verify recommendations against the current copy.";
    if (data.state === "ready" && data.mode === "prelaunch")
      return "This analysis uses a prelaunch draft. Validate search demand before choosing targets.";
    switch (data.state) {
      case "missing":
        return "No analysis yet. Ask before using analyze_app_fit, which consumes quota.";
      case "unlinked":
        return "Link a store app or prepare a listing draft for this market first.";
      case "running":
        return "Analysis in progress. Read get_aso_overview again later. Any prior results are historical.";
      case "failed":
        return "Analysis failed. Check canRefreshAt before requesting a refresh.";
      case "stale":
        return "This analysis is stale. Verify against the current listing.";
    }
  }
  if (kind === "listing_update")
    return data.update
      ? "Compare observed ranks with the previous listing. Timing alone cannot show causation."
      : "No comparable listing update was returned. Coverage or history may be incomplete.";
  if (kind === "suggest" && data.checkingRanks)
    return "Rank checks just started for this app. Ask again in a few minutes for ideas based on its rankings.";
  if (
    unscored &&
    (!rows.length || kind === "relevance" || kind === "discover")
  )
    return UNSCORED;
  if (pending)
    return `${pending} ranks are still loading, so counts are incomplete. Read again in a minute before comparing.`;
  if (!rows.length)
    return args.offset
      ? "No rows on this page. Try a smaller offset."
      : "No matching observations. Check filters, coverage and setup before inferring demand.";
  if (
    kind === "gap" &&
    Array.isArray(data.competitors) &&
    Number(data.trackedCompetitors) > data.competitors.length
  )
    return `Compares the first ${data.competitors.length} of ${data.trackedCompetitors} tracked competitors. Use research_keywords mode ranked with appId for the others.`;
  if (kind === "tracked")
    return "Changes are places gained over seven days. Missing observations do not establish rank loss.";
  if (kind === "ranked" && data.isSelf === false)
    return "Rank is the selected app’s position. Compare ownRank only where available.";
  return "Check search intent and the top results before targeting a term. Missing scores are unknown.";
}
export function intelligenceReport(kind: Kind, data: Row, args: Options) {
  const nested = (
    kind === "insights"
      ? data.result
      : kind === "listing_update"
        ? data.update
        : null
  ) as Row | null;
  const source =
    nested?.keywords ??
    data.rows ??
    data.candidates ??
    data.starters ??
    data.scores;
  let rows: Row[] = Array.isArray(source) ? source : [];
  if (kind === "tracked") {
    rows = rows.filter((row) => matches(row, args));
    if (args.view === "movers" || args.view === "declines")
      rows.sort(
        (a, b) => Math.abs(Number(b.delta7d)) - Math.abs(Number(a.delta7d)),
      );
  }
  if (kind === "insights")
    rows = rows.map((row) =>
      typeof row.relevance === "number"
        ? { ...row, relevance: Math.round(row.relevance * 100) }
        : row,
    );
  const unscored =
    rows.length > 0 &&
    rows.some((row) => fitOf(row) !== undefined) &&
    rows.every((row) => fitOf(row) == null);
  const pending =
    kind === "tracked"
      ? rows.filter((row) => row.rankStatus === "pending").length
      : 0;
  if (kind === "discover") {
    if (args.segment && args.segment !== "all")
      rows = rows.filter((row) => row.action === args.segment);
    const key = args.segment === "quick_win" ? "quickPriority" : "bestFit";
    rows = [...rows].sort((a, b) => Number(b[key] ?? 0) - Number(a[key] ?? 0));
  }
  if (kind === "tracked" || kind === "discover") rows = queryRows(rows, args);
  const offset = args.offset ?? 0;
  const limit = args.limit ?? 25;
  const total =
    kind === "ranked" && typeof data.total === "number"
      ? data.total
      : rows.length;
  const start = kind === "ranked" ? 0 : offset;
  const page = rows.slice(start, start + limit);
  const nextOffset = offset + page.length;
  const note = guidance(kind, data, page, args, { unscored, pending });
  const scope = {
    projectId: args.projectId,
    storeProvider:
      data.storeProvider ??
      (nested?.scope as Row)?.store ??
      args.storeProvider ??
      rows[0]?.storeProvider,
    country: data.country ?? args.country?.toLowerCase(),
    lang: data.lang ?? args.lang,
    appId: data.appId ?? args.appId,
  };
  const summary = pick(
    data,
    "summary limit keyword searchVisibility hasKeywordsAnyStore keywordStoreProviders covered hasCompetitors trackedCompetitors competitors relevanceChecked hasApp ownAppId isSelf ownRankAvailable totalKnown organicTotal rankedTotal checkingRanks state mode listingChanged computedAt canRefreshAt",
  );
  const info =
    kind === "insights" && nested
      ? pick(nested, "scope title peers warnings rankedCount checks")
      : kind === "listing_update" && nested
        ? pick(nested, "changedAt before after")
        : {};
  if (kind === "tracked" && args.detail === "full")
    summary.markets = data.markets;
  if (args.detail === "full" && kind === "discover")
    Object.assign(summary, pick(data, "app focus searchedSeeds"));
  const report = {
    ...scope,
    ...summary,
    ...info,
    kind,
    note,
    ...(pending ? { pendingRanks: pending } : {}),
    offset,
    total,
    ...(page.length && nextOffset < total
      ? kind === "ranked" && nextOffset > 1000
        ? { truncated: true, refine: "Narrow ranked results with q." }
        : { nextOffset }
      : {}),
    rows: args.detail === "full" ? page : page.map(compact),
  };
  return ok(
    args.detail === "full" ? report : withoutArtwork(report),
    titles[kind],
  );
}

export function performanceReport(
  data: Row,
  scope: { storeProvider: string; country: string; source: string },
  full: boolean,
) {
  const metrics =
    scope.storeProvider === "google_play"
      ? ["visitors", "acquisitions", "installs"]
      : ["impressions", "pageViews", "downloads", "installs"];
  const days: Row[] = Array.isArray(data.days) ? data.days : [];
  const series = metrics.map((metric) => {
    const values = days.map((day) =>
      typeof day[metric] === "number" ? (day[metric] as number) : null,
    );
    const observed = values.filter((v) => v != null);
    return {
      metric,
      total: observed.length ? observed.reduce((a, b) => a + b, 0) : null,
      reportedDays: observed.length,
    };
  });
  const guidance: Record<string, string> = {
    link_app: "Link the app in the dashboard before checking its performance.",
    connect_account:
      "Connect the store account in project settings. Keep credentials out of chat.",
    enable_reports:
      "Enable App Store reports in ASO Impact in the dashboard, then check again after processing.",
    connect_reports:
      "Connect the Play Console statistics bucket in ASO Impact in the dashboard.",
    permission: "Check the linked account’s store report permissions.",
    waiting: "Store reports are still processing. Check back later.",
    scope_empty:
      "No observations for this scope. Try worldwide with all traffic sources.",
    ready: "Totals include reported days only. Gaps indicate unavailable data.",
  };
  const note =
    guidance[String(data.status)] ?? "Store performance data is unavailable.";
  const summary = {
    ...scope,
    status: data.status,
    syncStatus: data.syncStatus,
    unavailableMetrics: data.unavailableMetrics,
    note,
    start: days[0]?.date,
    end: days.at(-1)?.date,
    dayCount: days.length,
    metrics: series,
  };
  return ok(full ? { ...data, ...summary } : summary, "Store performance");
}
