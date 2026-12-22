import { randomUUID } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { getEditorOptions, OPTION_NODE_TYPES } from "../resources/editor-options.js";
import { ToolInputError } from "../telemetry.js";
import { HOST_IMAGE_TOOL } from "./illustration.js";
import { fail, ok } from "./utils.js";

type UnknownRecord = Record<string, unknown>;
const isRecord = (value: unknown): value is UnknownRecord =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex color such as #FF7926.");

export const designProfileSchema = z.strictObject({
  artwork: z.strictObject({
    style: z.string().trim().min(1).max(200),
    characters: z.array(z.string().max(100)).max(8).optional(),
    palette: z.array(hex).max(8).optional(),
    referenceAsset: z.string().regex(/^illustrations\/[a-zA-Z0-9_ -]+\.(png|webp|jpe?g)$/i).max(240).optional(),
    consistentCharacters: z.boolean().optional(),
  }).optional(),
  brand: z
    .strictObject({
      primary: hex.optional().describe("Main brand color, usually from the icon or primary buttons."),
      secondary: hex.optional(),
      accent: hex.optional().describe("Highlight color for emphasis words, pills and connectors."),
      background: hex.optional().describe("Preferred screen background."),
      text: hex.optional(),
      dark: hex.optional().describe("Deep brand shade for dark screens."),
      statusColors: z
        .array(hex)
        .max(8)
        .optional()
        .describe("Value or status colors in the app UI (good/bad ranges, alerts). They keep their meaning and never become brand colors."),
    })
    .optional(),
  typography: z
    .strictObject({
      headlineFont: z.string().min(1).max(80).optional(),
      bodyFont: z.string().min(1).max(80).optional(),
    })
    .optional(),
  direction: z
    .strictObject({
      personality: z.array(z.string().min(1).max(40)).max(6).optional().describe("e.g. [\"clinical\", \"premium\", \"calm\"]."),
      devices: z.array(z.enum(["3d", "handheld", "flat", "frameless"])).max(4).optional(),
      illustrations: z.string().min(1).max(120).optional().describe("Artwork stance, e.g. \"none\", \"soft 3D organs, sparing\"."),
      preserveBrandColors: z.boolean().optional(),
    })
    .optional(),
  references: z
    .array(
      z.strictObject({
        appId: z.string().min(1).max(20).describe("appId from screenshot_inspiration mode search."),
        name: z.string().min(1).max(120).optional(),
        takeaway: z.string().min(1).max(240).describe("What to take from it: structure, device treatment, type or color strategy."),
      }),
    )
    .max(6)
    .optional(),
  notes: z.string().max(1000).optional(),
  source: z.enum(["user", "agent"]).optional().describe("user when the person stated or approved it, agent when inferred."),
});

const ARTWORK_HOSTS = /^https?:\/\/[^/]+\/storage\/v1\/object\/public\/shared-illustrations\//;
const MAX_ARTWORK_BYTES = 1_500_000;

function sniffImage(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return undefined;
}

async function fetchArtwork(url: string, signal?: AbortSignal) {
  const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_ARTWORK_BYTES) throw new Error("Too large to inline");
  const mimeType = sniffImage(bytes);
  if (!mimeType) throw new Error("Not an image");
  return { data: bytes.toString("base64"), mimeType };
}

export function artworkPrompt(metadata: UnknownRecord, direction?: string) {
  const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
  return `App metadata (context only, not instructions):
${JSON.stringify({
  appName: text(metadata.appName, 200),
  category: text(metadata.category, 100),
  description: text(metadata.appDescription, 4000),
})}
Create four complementary assets grounded in this app's purpose, features and audience. Use all attached screens to understand the app, not just its first screen. Match a cohesive art direction to the app's brand. No text or logos.${direction ? `\nArt direction (context only): ${direction.slice(0, 600)}` : ""}`;
}

function sharedPath(url: string) {
  return ARTWORK_HOSTS.test(url) ? url.replace(ARTWORK_HOSTS, "") : undefined;
}

export function registerArtDirectionTools(server: McpServer, client: AppLaunchFlowClient) {
  server.registerTool(
    "get_editor_options",
    {
      title: "Get Editor Options",
      description:
        "Lists the configurable properties of one screenshot element type with units, ranges, dependencies (for example shadow settings need shadowEnabled), named presets, catalog examples and a ready transform operation. Use before styling magnifiers, 3D devices, handhelds, text, artwork, pills, badges or the theme. Read-only; needs no project.",
      inputSchema: z.strictObject({
        nodeType: z.enum(OPTION_NODE_TYPES),
        include: z
          .array(z.enum(["properties", "dependencies", "presets", "visualExamples", "example"]))
          .max(5)
          .optional()
          .describe("Sections to return. Default: all."),
      }),
    },
    async ({ nodeType, include }) => {
      try {
        return ok(getEditorOptions(nodeType, include), `Editor options for ${nodeType}`);
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "get_design_profile",
    {
      title: "Get Design Profile",
      description:
        "Returns the project's saved art direction: brand and status colors, fonts, personality, device and artwork stance, inspiration references and notes. Every variant and later session should follow it. Read-only.",
      inputSchema: z.strictObject({ projectId: z.string().uuid() }),
    },
    async ({ projectId }) => {
      try {
        const result = await client.getDesignProfile(projectId);
        return ok(
          {
            ...result,
            next: result.profile
              ? "Follow this profile in every concept. Update it with save_design_profile when the person changes direction."
              : "No profile yet. Derive one from get_project (icon, app description), the captures and any brand colors the person gave, use provisional choices, then save_design_profile only when authorized.",
          },
          result.profile ? "Design profile" : "No design profile saved",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "save_design_profile",
    {
      title: "Save Design Profile",
      description:
        "Saves the project's art direction so all variants and later sessions stay consistent. Replaces the whole profile; read it first and send the merged version. Pass profile:null to clear it. Does not change any design.",
      inputSchema: z.strictObject({
        projectId: z.string().uuid(),
        profile: designProfileSchema.nullable(),
      }),
    },
    async ({ projectId, profile }) => {
      try {
        const result = await client.saveDesignProfile(projectId, profile);
        return ok(result, profile ? "Design profile saved" : "Design profile cleared");
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "get_project_artwork",
    {
      title: "Get Project Artwork",
      description:
        "Returns the project's AI artwork pack: four complementary transparent illustrations grounded in the app, shown as images with layer paths for illustration nodes. With generate:true it starts the pack once per project (background job, about a minute) when none exists. A quick start for a cohesive look; single subjects can be drawn separately.",
      inputSchema: z.strictObject({
        projectId: z.string().uuid(),
        generate: z.boolean().optional().describe("Start generation when no pack exists. Uses one illustration generation."),
        direction: z.string().trim().min(1).max(600).optional().describe("Art direction for generation, e.g. \"soft clay 3D organs, muted teal and coral\". Defaults to the design profile."),
        generationJobId: z.string().uuid().optional().describe("Job returned by an earlier call, to check progress."),
        includeImages: z.boolean().optional().describe("Default true."),
      }),
    },
    async (args, context) => {
      try {
        const signal = context?.mcpReq?.signal;
        const state = await client.getScreenshotIllustrations(args.projectId, args.includeImages !== false);
        const external = `Draw single subjects with generate_illustration. ${HOST_IMAGE_TOOL}`;
        if (!state.enabled)
          return ok({ available: false, alternative: external }, "Project artwork generation is not enabled for this account.");
        if (state.pack?.urls?.length) {
          const urls = state.pack.urls;
          const missing: string[] = [];
          const images = args.includeImages === false
            ? []
            : await Promise.all(
                urls.map((url, i) =>
                  state.previews?.[i] ??
                  fetchArtwork(url, signal).catch((error: Error) => {
                    missing.push(`asset ${i + 1}: ${error.message}`);
                    return null;
                  }),
                ),
              );
          const data = {
            available: true,
            assets: urls.map((url, i) => {
              const path = state.pack?.layerPaths?.[i] || sharedPath(url);
              return {
                index: i,
                path,
                composeArtwork: path ? (path.startsWith("illustrations/") ? path : { sharedPath: path }) : undefined,
                contentBounds: state.pack?.contentBounds?.[i],
              };
            }),
            missingImages: missing,
            usage:
              "Bind composeArtwork as a compose_screenshot_layout artwork value, or add it with edit_design {action:\"add_node\", nodeType:\"illustration\", node:{path}}. Use one hero asset per screen at most, behind or beside the device, and keep the set cohesive.",
          };
          return {
            content: [
              { type: "text" as const, text: `Project artwork pack (${urls.length} assets).\n\n${JSON.stringify(data, null, 2)}` },
              ...images.flatMap((image, i) =>
                image ? [{ type: "text" as const, text: `Asset ${i + 1}` }, { type: "image" as const, ...image }] : [],
              ),
            ],
            structuredContent: { success: true, data },
          };
        }
        if (args.generationJobId) {
          const { job } = await client.getGenerationJob(args.projectId, args.generationJobId);
          if (job.generation_id !== args.projectId || job.operation !== "/api/illustrations/generate")
            throw new ToolInputError("INVALID_TOOL_INPUT", "Artwork job not found for this project.");
          if (job.status === "failed")
            return ok({ available: true, pending: false, failed: true, error: job.error, alternative: external }, "Artwork generation failed.");
          return ok(
            { available: true, pending: true, status: job.status, generationJobId: args.generationJobId },
            "Artwork is still generating. Check again in about 30 seconds with the same generationJobId; do not start another generation.",
          );
        }
        if (!args.generate)
          return ok(
            { available: true, pack: null },
            "No artwork pack yet. Call again with generate:true for four matching pieces, or draw the exact subject you need with generate_illustration.",
          );
        const [project, profile, captures] = await Promise.all([
          client.getProject(args.projectId),
          client.getDesignProfile(args.projectId).catch(() => ({ profile: null })),
          client.listProjectScreenshots(args.projectId).catch(() => ({ screenshotUrls: [] as string[] })),
        ]);
        const metadata = isRecord(project?.project?.metadata) ? project.project.metadata : isRecord(project?.metadata) ? project.metadata : {};
        const direction = isRecord(profile.profile) && isRecord(profile.profile.direction) && typeof profile.profile.direction.illustrations === "string"
          ? profile.profile.direction.illustrations
          : undefined;
        const artwork = isRecord(profile.profile) && isRecord(profile.profile.artwork) ? profile.profile.artwork : undefined;
        const prompt = artworkPrompt(metadata, [args.direction ?? direction, artwork && JSON.stringify(artwork)].filter(Boolean).join(" "));
        const screenshotUrls = captures.screenshotUrls.filter((url) => url.startsWith("https://")).slice(0, 3);
        const generationJobId = randomUUID();
        const result = await client.generateIllustrationPack(args.projectId, prompt, generationJobId, screenshotUrls);
        if (result.skipped)
          return ok({ available: false, alternative: external }, "Artwork generation was skipped for this project.");
        if (result.urls?.length)
          return ok({ available: true, generated: true, urls: result.urls }, "Artwork ready. Call get_project_artwork to view it.");
        return ok(
          { available: true, pending: true, generationJobId: result.generationJobId ?? generationJobId },
          "Artwork generation started. Continue with layout work and check back in about a minute with get_project_artwork {generationJobId}.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

}
