import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { AppLaunchFlowClient } from "../client/api.js";
import { ToolInputError } from "../telemetry.js";
import { upstreamSignal } from "../request-context.js";

type Result = Awaited<
  ReturnType<AppLaunchFlowClient["renderScreenshotPreview"]>
>;
const ready = new Map<string, { expires: number; result: Result }>();
function invalid(message: string): never {
  throw new ToolInputError("INVALID_TOOL_INPUT", message);
}
export function previewAdvice(r: Result) {
  if (r.status === "expired")
    return "Preview expired. Request a fresh preview.";
  if (r.reason === "asset_unavailable") {
    const where = r.screen != null ? " on screen " + (r.screen + 1) : "";
    return (
      "Check the " +
      (r.assetType ?? "asset") +
      (r.elementId ? " " + r.elementId : "") +
      where +
      ". Replace or restore the asset before retrying the preview."
    );
  }
  if (r.reason === "font_unavailable")
    return "A font of this design could not be loaded, so nothing was drawn. Retry once. If it fails again, use a built-in family such as Poppins, Inter or Montserrat, or upload the font file under a new family name.";
  return "Preview failed. Retry only the preview with fewer screens or inspect the assets.";
}
export async function renderDraft(
  client: AppLaunchFlowClient,
  input: Record<string, unknown>,
  revisionKey?: string,
  pause: (ms: number) => Promise<unknown> = (ms) =>
    sleep(ms, undefined, { signal: upstreamSignal(ms + 5000) }),
  initial?: Result,
): Promise<Result> {
  const key =
    revisionKey &&
    createHash("sha256")
      .update(
        JSON.stringify([
          client.credentials.baseUrl,
          client.credentials.token,
          revisionKey,
          input,
        ]),
      )
      .digest("hex");
  if (key) {
    const hit = ready.get(key);
    if (hit && hit.expires > Date.now()) return hit.result;
  }
  const deadline = Date.now() + 21000;
  let result = initial ?? await client.renderScreenshotPreview(input);
  const id = result.previewId;
  if (!/^[a-f0-9]{64}$/.test(id)) invalid("Missing preview identity.");
  for (const delay of [750, 1250, 1800, 2400, 3000, 3500, 4000]) {
    if (result.status !== "pending" || Date.now() + delay > deadline) break;
    await pause(delay);
    result = await client.renderScreenshotPreview({
      projectId: input.projectId,
      previewId: id,
    });
    if (result.previewId !== id) invalid("Preview mismatch.");
  }
  if (result.status !== "ready") {
    const { status, reason, screen, elementId, assetType } = result;
    return { status, previewId: id, reason, screen, elementId, assetType };
  }
  if (
    !result.image ||
    result.image.length > 1800000 ||
    !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(result.image) ||
    !result.screens?.length
  )
    invalid("Invalid JPEG.");
  const value = {
    status: result.status,
    image: result.image,
    screens: result.screens,
    previewId: id,
  };
  if (key) {
    while (ready.size >= 16) ready.delete(ready.keys().next().value!);
    const entry = { expires: Date.now() + 30000, result: value };
    ready.set(key, entry);
    setTimeout(() => {
      if (ready.get(key) === entry) ready.delete(key);
    }, 30000).unref();
  }
  return value;
}
