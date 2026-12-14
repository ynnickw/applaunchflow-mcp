import { createHash } from "node:crypto";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Only accept the two read-only preview shapes shipped before 0.13. The
// current tool still performs all validation, authorization and rendering handoff.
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
    params: { ...body.params, name: "preview_layout", arguments: target },
  };
}

// A legacy stateless transport has no persistent channel across a rollout.
// Ask once on the first call from a connection that skipped discovery on this
// process. Keep only bounded fingerprints, never credentials or tool payloads.
export function createCatalogRefresh() {
  const seen = new Set<string>();
  return (token: string, method: string, stale: boolean) => {
    if (method !== "tools/list" && method !== "tools/call") return false;
    const id = createHash("sha256").update(token).digest("hex");
    const key = stale ? "legacy:" + id : id;
    if (seen.has(key)) return false;
    if (seen.size >= 2048) seen.clear();
    seen.add(id);
    seen.add(key);
    return method === "tools/call";
  };
}
