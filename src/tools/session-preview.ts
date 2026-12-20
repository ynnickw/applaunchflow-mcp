import { setTimeout as sleep } from "node:timers/promises";
import type { AppLaunchFlowClient } from "../client/api.js";
import { ToolInputError } from "../telemetry.js";
function invalid(message: string): never {
  throw new ToolInputError("INVALID_TOOL_INPUT", message);
}
export async function renderDraft(
  client: AppLaunchFlowClient,
  input: Record<string, unknown>,
) {
  let result = await client.renderScreenshotPreview(input);
  const id = result.previewId;
  if (!/^[a-f0-9]{64}$/.test(id)) invalid("Missing preview identity.");
  for (let i = 0; result.status === "pending" && i < 3; i++) {
    await sleep(900 * (i + 1));
    result = await client.renderScreenshotPreview({
      projectId: input.projectId,
      previewId: id,
    });
    if (result.previewId !== id) invalid("Preview mismatch.");
  }
  if (result.status !== "ready")
    return { status: result.status, previewId: id };
  if (
    !result.image ||
    result.image.length > 1800000 ||
    !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(result.image)
  )
    invalid("Invalid JPEG.");
  return {
    status: result.status,
    image: result.image,
    screens: result.screens,
  };
}
