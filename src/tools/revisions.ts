import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
export const revision = z.strictObject({
  projectId: z.string().uuid(),
  sessionId: z.string().uuid(),
  revision: z.number().int().min(1).max(10000),
});
export type Revision = z.infer<typeof revision>;
export async function readRevision(client: AppLaunchFlowClient, ref: Revision) {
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
  return ref;
}
