import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { McpServer } from "@modelcontextprotocol/server";
import sharp from "sharp";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { upstreamSignal } from "../request-context.js";
import { ToolInputError } from "../telemetry.js";
import { fetchRemoteAsset, readResponseWithLimit } from "./assets.js";
import { fail, ok } from "./utils.js";

type UnknownRecord = Record<string, unknown>;
const isRecord = (value: unknown): value is UnknownRecord =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const MAX_PROMPT = 500;
const PREVIEW_WIDTH = 512;
const REFERENCE_PATH = /^(illustrations|backgrounds|(mobile|tablet|desktop|watch)\/(ios|android))\/[^/\\%?#:]+$/;
export const HOST_IMAGE_TOOL =
  "Your host's own image tool works too, for example image generation in Codex: ask for a transparent PNG with one subject, then upload_asset with fileType illustration.";

export function illustrationPath(projectId: string, value: string): string | undefined {
  if (!URL.canParse(value)) return undefined;
  const url = new URL(value);
  const marker = `/screenshots/${projectId}/`;
  const at = url.pathname.indexOf(marker);
  const path = url.searchParams.get("alf_source") || (at < 0 ? "" : decodeURIComponent(url.pathname.slice(at + marker.length)));
  return /^illustrations\/[^/\\]+$/.test(path) ? path : undefined;
}

export function illustrationPrompt(prompt: string, profile?: unknown): string {
  const { artwork, brand } = isRecord(profile) ? profile : {};
  const style = isRecord(artwork) && typeof artwork.style === "string" ? artwork.style : undefined;
  const palette =
    isRecord(artwork) && Array.isArray(artwork.palette) && artwork.palette.length
      ? artwork.palette
      : isRecord(brand)
        ? [brand.primary, brand.secondary, brand.accent]
        : [];
  const colors = palette.filter((color): color is string => typeof color === "string");
  return [style && `Style: ${style}`, colors.length && `Colors: ${colors.join(", ")}`]
    .filter((line): line is string => Boolean(line))
    .reduce((text, line) => (`${text}\n${line}`.length <= MAX_PROMPT ? `${text}\n${line}` : text), prompt);
}

async function referenceUrls(client: AppLaunchFlowClient, projectId: string, paths: string[]) {
  const urls = new Map<string, string>();
  if (paths.some((path) => !path.startsWith("illustrations/"))) {
    const captures = await client.listProjectScreenshots(projectId);
    captures.paths.forEach((path, i) => urls.set(path, captures.screenshotUrls[i]));
  }
  if (paths.some((path) => path.startsWith("illustrations/"))) {
    const { illustrations = [] } = await client.listProjectIllustrations(projectId);
    for (const item of illustrations) urls.set(item.path, item.signedUrl);
  }
  return paths.map((path) => {
    const url = urls.get(path);
    if (!url?.startsWith("https://"))
      throw new ToolInputError("INVALID_TOOL_INPUT", `Reference ${path} was not found in this project.`);
    return url;
  });
}

async function preview(url: string) {
  const { response } = await fetchRemoteAsset(url, "image/*");
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`HTTP ${response.status}`);
  }
  const data = await sharp(await readResponseWithLimit(response), { limitInputPixels: 40_000_000 })
    .resize({ width: PREVIEW_WIDTH, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  return { type: "image" as const, data: data.toString("base64"), mimeType: "image/webp" };
}

export function registerIllustrationTools(
  server: McpServer,
  client: AppLaunchFlowClient,
  pause: (ms: number) => Promise<unknown> = (ms) => sleep(ms, undefined, { signal: upstreamSignal(ms + 5000) }),
) {
  server.registerTool(
    "generate_illustration",
    {
      title: "Generate Illustration",
      description:
        "Draws new artwork for the designs of a project: a mascot, character, 3D object, icon, prop, sticker, scene cut-out or pattern in any style. Returns transparent PNG files saved in the project, each with its layer path and a preview. Saved artwork style and brand colors are added to the prompt. Runs in the background for about a minute: the first call returns a generationJobId, a call with that id returns the pictures. Each generation uses one illustration of the plan allowance.",
      inputSchema: z.strictObject({
        projectId: z.string().uuid(),
        prompt: z
          .string()
          .trim()
          .min(1)
          .max(MAX_PROMPT)
          .optional()
          .describe("One subject with pose, material, style, light and colors, e.g. \"friendly green parrot holding a coffee cup, soft clay 3D, three-quarter view\"."),
        variations: z
          .union([z.literal(1), z.literal(4)])
          .default(1)
          .describe("1 gives one picture of 1024 px. 4 gives four smaller takes of 512 px on the same subject to choose from."),
        references: z
          .array(z.string().max(1024).regex(REFERENCE_PATH))
          .max(3)
          .default([])
          .describe("Project paths of illustrations or captures to match in character, style or colors."),
        generationJobId: z.string().uuid().optional().describe("Id of a running generation. Returns its pictures and starts nothing new."),
      }),
    },
    async ({ projectId, prompt, variations, references, generationJobId }) => {
      try {
        if (!generationJobId) {
          if (!prompt) throw new ToolInputError("INVALID_TOOL_INPUT", "Pass a prompt, or the generationJobId of a running generation.");
          const [saved, urls] = await Promise.all([
            client.getDesignProfile(projectId).catch(() => ({ profile: null })),
            references.length ? referenceUrls(client, projectId, references) : [],
          ]);
          const id = randomUUID();
          const started = await client.generateIllustration(
            { count: variations, projectId, prompt: illustrationPrompt(prompt, saved.profile), screenshotUrls: urls },
            id,
          );
          return ok(
            { pending: true, generationJobId: started.generationJobId ?? id },
            "Drawing started. Continue with the layout and call again with this generationJobId in about 40 seconds. Do not start the same picture twice.",
          );
        }
        let { job } = await client.getGenerationJob(projectId, generationJobId);
        if (job.generation_id !== projectId || job.operation !== "/api/illustrations/generate")
          throw new ToolInputError("INVALID_TOOL_INPUT", "This generation does not belong to the project's illustrations.");
        for (let tries = 0; tries < 4 && job.status !== "completed" && job.status !== "failed"; tries++) {
          await pause(5000);
          ({ job } = await client.getGenerationJob(projectId, generationJobId));
        }
        if (job.status === "failed")
          return ok(
            { pending: false, failed: true, error: job.error, alternative: HOST_IMAGE_TOOL },
            `The picture was not created: ${job.error ?? "unknown error"}`,
          );
        if (job.status !== "completed")
          return ok({ pending: true, generationJobId }, "Still drawing. Call again with the same generationJobId in about 20 seconds.");
        const urls = (job.response_body?.urls ?? []).filter((url): url is string => typeof url === "string");
        const { contentBounds, width, height } = job.response_body?.generation ?? {};
        const images = await Promise.all(urls.map((url) => preview(url).catch(() => undefined)));
        const illustrations = urls.map((url, i) => ({
          path: illustrationPath(projectId, url),
          size: width && height ? [width, height] : undefined,
          contentBounds: contentBounds?.[i],
          previewShown: Boolean(images[i]),
        }));
        const result = ok(
          { pending: false, illustrations },
          "Look at each picture. Add a good one with edit_design add_node, nodeType illustration and node {path}. To keep a character or style, pass its path in references for the next one.",
        );
        return { ...result, content: [...result.content, ...images.filter((image) => image !== undefined)] };
      } catch (error) {
        return fail(error);
      }
    },
  );
}
