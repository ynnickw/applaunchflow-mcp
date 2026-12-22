import { createHash } from "node:crypto";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function normalizePreviewCall(body: unknown): unknown {
  if (!record(body) || body.method !== "tools/call" || !record(body.params))
    return body;
  const { name, arguments: args } = body.params;
  if (!record(args)) return body;
  const saved = name === "preview_screenshots" && !("layout" in args);
  const draft =
    name === "preview_layout" && record(args.layout) && "maxEdge" in args;
  if (!saved && !draft) return body;
  const { maxEdge, ...target } = args;
  if (
    maxEdge !== undefined &&
    (typeof maxEdge !== "number" ||
      !Number.isInteger(maxEdge) ||
      maxEdge < 200 ||
      maxEdge > 1600)
  )
    return body;
  return {
    ...body,
    params: { ...body.params, name: "preview_screenshot_set", arguments: target },
  };
}

const MAX_SEEN_FINGERPRINTS = 2048;

export function createCatalogRefresh() {
  const seen = new Set<string>();
  return (token: string, method: string, stale: boolean, profile = "full") => {
    if (method !== "tools/list" && method !== "tools/call") return false;
    const id = createHash("sha256").update(profile).update("\0").update(token).digest("hex");
    const key = stale ? "legacy:" + id : id;
    if (seen.has(key)) return false;
    if (seen.size >= MAX_SEEN_FINGERPRINTS) seen.clear();
    seen.add(id);
    seen.add(key);
    return method === "tools/call";
  };
}
