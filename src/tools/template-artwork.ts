import { randomUUID } from "node:crypto";
import {
  screenshotSheetGrid,
  sheetJpegQualities,
  sheetMaxLength,
  startScreenshotArtwork,
} from "../contracts/screenshotArtworkFlow.js";
import sharp from "sharp";
import { sleepWithSignal, type AppLaunchFlowClient } from "../client/api.js";
import { upstreamSignal } from "../request-context.js";
import { resolveUploadPayload } from "./assets.js";

async function contactSheet(urls: string[], signal: AbortSignal) {
  const { width, height, cellWidth, cellHeight, padding, columns, background } =
    screenshotSheetGrid(urls.length);
  const tiles = [];
  for (const [index, url] of urls.entries()) {
    signal.throwIfAborted();
    const [image] = await resolveUploadPayload({ url });
    const input = await sharp(image.buffer, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(cellWidth - padding * 2, cellHeight - padding * 2, {
        fit: "contain",
        background,
      })
      .png()
      .toBuffer();
    tiles.push({
      input,
      left: (index % columns) * cellWidth + padding,
      top: Math.floor(index / columns) * cellHeight + padding,
    });
  }
  const sheet = sharp({
    create: { width, height, channels: 3, background },
  }).composite(tiles);
  for (const quality of sheetJpegQualities) {
    const bytes = await sheet.jpeg({ quality }).toBuffer();
    const data = "data:image/jpeg;base64," + bytes.toString("base64");
    if (data.length <= sheetMaxLength) return data;
  }
  throw new Error("Screenshot contact sheet exceeds the artwork size limit");
}

function artworkRequest(
  client: AppLaunchFlowClient,
  projectId: string,
  signal: AbortSignal,
): typeof fetch {
  return async (input, init) => {
    signal.throwIfAborted();
    if (
      input === `/api/projects/${projectId}/screenshot-illustrations` &&
      !init?.method
    )
      return Response.json(await client.getScreenshotIllustrations(projectId));
    if (input !== "/api/illustrations/generate" || init?.method !== "POST")
      throw new Error("Unexpected screenshot artwork operation");
    const result = await client.requestJson<{
      generationJobId?: string;
      pending?: boolean;
    }>(input, {
      method: "POST",
      body: JSON.parse(String(init.body)),
      headers: { Prefer: "respond-async", "X-Generation-Job-Id": randomUUID() },
      timeoutMs: 300_000,
      signal,
    });
    if (!result.generationJobId)
      return Response.json(result, { status: result.pending ? 202 : 200 });
    for (;;) {
      signal.throwIfAborted();
      const { job } = await client.getGenerationJob(
        projectId,
        result.generationJobId,
      );
      if (job.generation_id !== projectId || job.operation !== input)
        throw new Error("Mismatched project artwork job");
      if (job.status === "completed" && job.response_body)
        return Response.json(job.response_body, {
          status: job.response_status ?? 200,
        });
      if (job.status !== "queued" && job.status !== "running")
        throw new Error("Project artwork unavailable");
      await sleepWithSignal(2000, signal);
    }
  };
}

export async function prepareTemplateArtwork(
  client: AppLaunchFlowClient,
  projectId: string,
  selectedPaths: string[],
  cancel: AbortSignal,
) {
  const signal = upstreamSignal(300_000, cancel);
  const result = await startScreenshotArtwork<
    unknown,
    { panoramas?: unknown[]; highlights?: unknown[] }
  >(
    async () => {
      const { project } = await client.getProject(projectId);
      if (!project?.metadata) throw new Error("App details are missing");
      return project.metadata;
    },
    artworkRequest(client, projectId, signal),
    async () => {
      signal.throwIfAborted();
      const library = await client.listProjectScreenshots(projectId);
      const urls = selectedPaths.map(
        (path) => library.screenshotUrls[library.paths.indexOf(path)],
      );
      if (urls.some((url) => !url))
        throw new Error("Selected screenshot unavailable");
      return contactSheet(urls, signal);
    },
    projectId,
    (ms) => sleepWithSignal(ms, signal),
  );
  if (result.error !== null || (!result.cacheHit && !result.projectPack))
    return { artwork: "stock" };
  return {
    artwork: result.cacheHit ? "reused" : "generated",
    artworkCounts: {
      pictures: new Set(result.urls).size,
      backgrounds: result.scenery?.panoramas?.length ?? 0,
      objects: result.scenery?.highlights?.length ?? 0,
    },
  };
}
