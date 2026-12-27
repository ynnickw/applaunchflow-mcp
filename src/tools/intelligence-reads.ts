import type { AppLaunchFlowClient } from "../client/api.js";

type Row = Record<string, unknown>;

const MAX_READS = 5;
const MAX_WAIT_MS = 20_000;

const pendingCount = (data: Row, needed: (row: Row) => boolean) =>
  ((Array.isArray(data.rows) ? data.rows : []) as Row[]).filter(
    (row) => row.rankStatus === "pending" && needed(row),
  ).length;

export async function readUntilRanked<T extends Row>(
  read: () => Promise<T>,
  needed: (row: Row) => boolean = () => true,
): Promise<T> {
  const started = Date.now();
  let data = await read();
  let pending = pendingCount(data, needed);
  for (
    let reads = 1;
    pending && reads < MAX_READS && Date.now() - started < MAX_WAIT_MS;
    reads++
  ) {
    const next = await read().catch(() => null);
    if (!next) break;
    const left = pendingCount(next, needed);
    data = next;
    if (left >= pending) break;
    pending = left;
  }
  return data;
}

const ALIASES: Record<string, string> = { uk: "gb" };

export async function uncoveredMarkets(
  client: AppLaunchFlowClient,
  projectId: string,
  stores: string[],
  countries: string[],
): Promise<string | null> {
  const options = await client
    .requestJson<{
      coveredByStore?: Record<string, string[]>;
    }>("/api/v1/intelligence/setup/options", { query: { projectId } })
    .catch(() => null);
  const coveredByStore = options?.coveredByStore;
  if (!coveredByStore) return null;
  const problems = stores.flatMap((store) => {
    const covered = coveredByStore[store];
    if (!covered) return [];
    const missing = countries.filter((country) => !covered.includes(country));
    return missing.length ? [{ store, missing }] : [];
  });
  if (!problems.length) return null;
  const hints = [
    ...new Set(problems.flatMap(({ missing }) => missing)),
  ].flatMap((country) =>
    ALIASES[country] ? [`Use ${ALIASES[country]} instead of ${country}.`] : [],
  );
  return [
    ...problems.map(
      ({ store, missing }) =>
        `Ranks are not collected for ${missing.join(", ")} on ${store}.`,
    ),
    ...hints,
    "Nothing was changed. Read get_aso_overview view coverage for available countries.",
  ].join(" ");
}

const ARTWORK = new Set(["iconUrl", "screenshots"]);

export function withoutArtwork(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutArtwork);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, entry]) =>
      ARTWORK.has(key) ? [] : [[key, withoutArtwork(entry)]],
    ),
  );
}

export function pageOf<T>(rows: T[], limit: number, offset = 0) {
  const page = rows.slice(offset, offset + limit);
  const next = offset + page.length;
  return {
    page,
    paging: {
      total: rows.length,
      offset,
      ...(page.length && next < rows.length ? { nextOffset: next } : {}),
    },
  };
}
