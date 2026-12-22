import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
export const revision = z.strictObject({
  projectId: z.string().uuid(),
  sessionId: z.string().uuid(),
  revision: z.number().int().min(1).max(10000),
});
export type Revision = z.infer<typeof revision>;

const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX_ENTRIES = 32;
const written = new Map<string, { expires: number; snapshot: string }>();

function cacheKey(client: AppLaunchFlowClient, ref: Revision) {
  const { baseUrl, token } = client.credentials;
  return createHash("sha256")
    .update(
      JSON.stringify([
        baseUrl,
        token,
        ref.projectId,
        ref.sessionId,
        ref.revision,
      ]),
    )
    .digest("hex");
}

export async function readRevision(client: AppLaunchFlowClient, ref: Revision) {
  const hit = written.get(cacheKey(client, ref));
  if (hit && hit.expires > Date.now()) return JSON.parse(hit.snapshot);
  const response = await client.requestJson<{ snapshot: unknown }>(
    "/api/v1/designs/revisions",
    { method: "POST", body: revision.parse(ref) },
  );
  return response.snapshot;
}
export async function appendRevision(
  client: AppLaunchFlowClient,
  projectId: string,
  snapshot: unknown,
  previous?: Revision,
) {
  const ref = revision.parse({
    projectId,
    sessionId: previous?.sessionId ?? randomUUID(),
    revision: (previous?.revision ?? 0) + 1,
  });
  const result = await client.requestJson<{ saved: boolean }>(
    "/api/v1/designs/revisions",
    { method: "POST", body: { ...ref, snapshot } },
  );
  if (!result.saved) throw new Error("Could not confirm revision storage.");
  while (written.size >= CACHE_MAX_ENTRIES)
    written.delete(written.keys().next().value!);
  written.set(cacheKey(client, ref), {
    expires: Date.now() + CACHE_TTL_MS,
    snapshot: JSON.stringify(snapshot),
  });
  return ref;
}
