import { buildTemplateGalleryUrl } from "../template-previews.js";
import { previewChecks } from "./design-review.js";
import { previewAdvice } from "./session-preview.js";
import {

  browserPreviewLink,
  browserPreviewOption,
} from "./review-snapshot.js";
import {
  compactLayout,
  draftSchema,
  expandComposition,
} from "./screenshot-composition.js";
import { ToolInputError } from "../telemetry.js";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { fail, ok, startProgressHeartbeat } from "./utils.js";

export const PREVIEW_DISPLAY_SIZES = [
  "6.9",
  "6.5",
  "6.3",
  "6.1",
  "duo-inner",
  "duo-outer",
  "13",
  "12.9",
  "11",
  "10.5",
  "play-high",
  "preview",
] as const;

import { draftRef, loadDraft } from "./studio.js";
const previewSchema = z.strictObject({
  style: z.strictObject({
    catalogKey: z.string().regex(/^[a-f0-9]{64}$/i),
    templateId: z.string().min(1).max(100),
    paletteMode: z.enum(["v1", "v2"]).optional(),
  }).optional().describe("Exact personalized dashboard style before saving."),
  draft: draftRef.optional(),
  browserPreview: browserPreviewOption,
  review: z.boolean().optional().describe("The server JPEG is returned directly for inspection, including when true."),
  projectId: z.string().uuid(),
  variantId: z
    .string()
    .uuid()
    .optional()
    .describe(
      "Saved screenshot variant. Omit for the active variant or when supplying a draft.",
    ),
  language: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .optional()
    .describe("Defaults to the project's source language."),
  platform: z
    .enum(["ios", "android"])
    .optional()
    .describe(
      "For saved designs, choose the store platform to inspect its primary size. Omit for the authored canvas.",
    ),
  device: z.enum(["phone", "tablet", "desktop"]).optional(),
  displaySize: z
    .enum(PREVIEW_DISPLAY_SIZES)
    .optional()
    .describe(
      "Optional store size override. Drafts otherwise keep their own canvas.",
    ),
  screens: z
    .array(z.number().int().nonnegative())
    .min(1)
    .max(6)
    .optional()
    .describe(
      "Distinct zero-based positions in design order. Defaults to the first six.",
    ),
  layout: draftSchema
    .refine((layout) => !("composition" in layout))
    .or(compactLayout)
    .optional()
    .describe(
      "Complete unsaved draft with project-relative assets or {composition: inputs} from compose_screenshot_layout for any gallery target. Preserve neighboring screens for panoramas and overflow. Omit for saved designs.",
    ),
});

function preparedGallery(client: AppLaunchFlowClient, args: z.infer<typeof previewSchema>) {
  if (!args.style) return undefined;
  return buildTemplateGalleryUrl(client.credentials.baseUrl, {
    generationId: args.projectId,
    deviceType: args.device ?? "phone",
    selectedTemplateId: args.style.templateId,
    catalogKey: args.style.catalogKey,
    paletteMode: args.style.paletteMode ?? "v1",
    applySelection: true,
  });
}

export function registerScreenshotExtraTools(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  async function inspect({draft, layout, previewId, ...args}: Omit<z.infer<typeof previewSchema>, "review" | "browserPreview"> & {previewId?:string}, ctx: Parameters<typeof startProgressHeartbeat>[0]) {
      const stop = startProgressHeartbeat(ctx, "Rendering screenshot preview…");
      try {
        if (
          [args.style, draft, layout, previewId, args.variantId].filter(Boolean).length >
            1 ||
          (previewId && Object.keys(args).some((k) => k !== "projectId")) ||
          (args.screens && new Set(args.screens).size !== args.screens.length)
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Choose one style, layout, draft or variant and distinct screens. Resume with only projectId and previewId.",
          );
        if (draft) layout = await loadDraft(client, args.projectId, draft, args.platform);
        if (layout && "composition" in layout) {
          const expanded = await expandComposition(client, layout, {
            device: args.device,
            platform: args.platform,
          });
          layout = expanded.layout;
          args.platform = expanded.platform;
          args.device = expanded.device;
        }
        const count = layout && "screens" in layout ? layout.screens.length : undefined;
        if (count !== undefined && args.screens?.some(i => i >= count))
          throw new ToolInputError("INVALID_TOOL_INPUT", "Screen out of range.");
        const galleryUrl = preparedGallery(client, args);
        const deadline = Date.now() + 18000;
        let id = previewId;
        let delay = 750;
        for (;;) {
          const result = await client.renderScreenshotPreview(
            id
              ? { projectId: args.projectId, previewId: id }
              : { ...args, layout },
          );
          if (
            !result.previewId ||
            !/^[a-f0-9]{64}$/.test(result.previewId) ||
            (id && id !== result.previewId)
          )
            throw new Error(
              "The dashboard did not return a server preview. Retry the preview without repeating the edit.",
            );
          id = result.previewId;
          if (result.status === "ready") {
            const image = result.image;
            if (
              !image ||
              image.length > 1800000 ||
              !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(image) ||
              !result.screens?.length
            )
              throw new Error("Missing or invalid preview JPEG.");
            return {
              structuredContent: { success: true, data: { status: "ready", screens: result.screens, ...(galleryUrl ? {galleryUrl} : {}), ...(layout ? previewChecks(layout, result.screens) : {}) } },
              content: [
                { type: "image" as const, mimeType: "image/jpeg", data: image },
                {
                  type: "text" as const,
                  text:
                    "Preview of screens " +
                    result.screens.map((i) => i + 1).join(", ") +
                    " in design order. No export or design change. Inspect the JPEG at store size. Check line breaks, clearance around text, phone edges, crop alignment and seams. For design requests, fix concrete defects in the draft and recheck the affected panels before presenting. Preserve intentional crops and untouched panels. Gallery visibility depends on the host. Do not invent image links." +
                    (galleryUrl ? "\nFor this choice share this exact gallery link. Confirmation saves a new variant. " + galleryUrl : ""),
                },
              ],
            };
          }
          if (result.status !== "pending") {
            const failure = fail(new Error(previewAdvice(result)));
            const { status, reason, screen, elementId, assetType } = result;
            return {
              ...failure,
              structuredContent: {
                ...failure.structuredContent,
                preview: { status, reason, screen, elementId, assetType },
              },
            };
          }
          if (Date.now() + delay >= deadline)
            return ok(
              { status: "pending", projectId: args.projectId, previewId: id, ...(galleryUrl ? {galleryUrl} : {}) },
              (previewId
                ? "The preview is still pending. Stop automatic tool retries. Do not repeat the edit or approve without the JPEG. Keep the IDs for a later check."
                : "Compatible galleries refresh automatically. For visual inspection, use get_screenshot_preview once with only projectId and previewId if available. Do not start another preview or approve without the JPEG.") + (galleryUrl ? " Keep this galleryUrl for the chosen style." : ""),
            );
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay = Math.min(3000, delay * 2);
        }
      } catch (error) {
        return fail(error);
      } finally {
        stop();
      }
  }
  server.registerTool(
    "get_screenshot_preview",
    {
      title: "Check screenshot preview",
      description: "Wait for an existing screenshot preview and retrieve its JPEG without opening another gallery. Only use the returned projectId and previewId. If still pending, stop automatic retries.",
      inputSchema: z.strictObject({
        projectId: previewSchema.shape.projectId,
        previewId: z.string().regex(/^[a-f0-9]{64}$/),
      }),
    },
    inspect,
  );
  server.registerTool(
    "preview_screenshot_set",
    {
      title: "Inspect screenshot set",
      description:
        "Render a stitched low-resolution JPEG directly in chat for visual revisions, including panoramas and overflowing devices. Personalized style, saved variant, draft or layout. Up to ten screens in design order. Includes a preview gallery in compatible clients. No save or export credit required. Subject to preview limits. Pending results include retrieval instructions.",
      inputSchema: previewSchema
        .omit({ review: true, browserPreview: true })
        .extend({
          screens: z
            .array(z.number().int().nonnegative())
            .min(1)
            .max(10)
            .optional()
            .describe(
              "Distinct zero-based indices. Defaults to the first ten. Include neighbors to check shared edges.",
            ),
          previewId: z
            .string()
            .regex(/^[a-f0-9]{64}$/)
            .optional()
            .describe("Resume a pending render for this project."),
        }),
    },
    inspect,
  );

  server.registerTool(
    "preview_layout",
    {
      title: "Preview Screenshots",
      description: "Server-rendered JPEG of a personalized style, saved layout or private draft. Optional browserPreview creates a private single-use link. No save or export.",
      inputSchema: previewSchema,
    },
    async ({ review, ...args }, ctx) => {
      if (!args.browserPreview) {
        const { browserPreview, ...input } = args;
        return inspect(input, ctx);
      }
      try {
        if (args.style && (args.layout || args.draft || args.variantId))
          throw new ToolInputError("INVALID_TOOL_INPUT", "Choose only one style, layout, draft or variant.");
        if (args.draft) {
          if (args.layout || args.variantId)
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              "Choose only one draft, layout or variant.",
            );
          args.layout = await loadDraft(client, args.projectId, args.draft, args.platform);
          delete args.draft;
        }
        if (review)
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Choose either browserPreview or review.",
          );
        if (args.layout && args.variantId)
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Supply either a draft layout or a saved variant.",
          );
        let layout = args.layout;
        const draftResult =
          layout && "composition" in layout
            ? await expandComposition(client, layout, {
                device: args.device,
                platform: args.platform,
              })
            : undefined;
        if (draftResult) layout = draftResult.layout;
        const screenCount =
          layout && "screens" in layout ? layout.screens.length : 0;
        if (
          args.screens &&
          (new Set(args.screens).size !== args.screens.length ||
            args.screens.some((i) => args.layout && i >= screenCount))
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Choose distinct positions within the layout.",
          );
        const result = await client.prepareScreenshotPreview(
          draftResult
            ? {
                ...args,
                layout,
                platform: draftResult.platform,
                device: draftResult.device,
              }
            : args,
        );
        const draft = Boolean(args.layout || args.style);
        const count = result.clientLayout?.screens?.length;
        if (
          result.draft !== draft ||
          result.projectId !== args.projectId ||
          (draft
            ? result.variantId !== null
            : !result.variantId ||
              (args.variantId && args.variantId !== result.variantId)) ||
          !count ||
          !result.screens?.length ||
          result.screens.length > 6 ||
          result.screens.some(
            (i, index) =>
              !Number.isInteger(i) ||
              i < 0 ||
              i >= count ||
              (index > 0 && i <= result.screens[index - 1]),
          )
        )
          throw new Error(
            "The dashboard did not return the requested client layout. No design was changed.",
          );
        const assetIssues = result.assetIssues ?? [];
        const warnings = result.warnings ?? [];
        const readiness = {
          ready: assetIssues.length === 0,
          ...(assetIssues.length ? { assetIssues } : {}),
          ...(warnings.length ? { warnings } : {}),
        };
        const browserPreviewInstructions = 'Open previewUrl privately once. Never share this bearer link or send it to another service. Wait for main[data-preview-state="ready"] and inspect the image. Request a fresh link if needed, never repeat an edit.';
        return ok(
          {
            ...browserPreviewLink(client, result.browserPreview, "screenshots"),
            ...(args.style ? {galleryUrl: preparedGallery(client,args)} : {}),
            draft,
            screens: result.screens,
            screenCount: count,
            device: result.device,
            platform: result.platform,
            language: result.language,
            size: result.size,
            ...readiness,
          },
          assetIssues.length
            ? `NOT READY: ${assetIssues.length} referenced asset(s) are missing and will render blank. Fix them before visual approval. ${browserPreviewInstructions}`
            : browserPreviewInstructions,
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "list_fonts",
    {
      title: "List Fonts",
      description:
        "Lists built-in, Google and project-uploaded font families with their available weights. Layout validation accepts these exact family names in rich-text font fields. Read-only.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        query: z
          .string()
          .max(100)
          .optional()
          .describe(
            "Case-insensitive substring filter, e.g. 'serif' or 'grotesk'.",
          ),
        limit: z.number().int().min(1).max(1000).optional(),
      }),
    },
    async ({ projectId, query, limit }) => {
      try {
        return ok(
          await client.listFonts({ projectId, query, limit }),
          "Font families available to layouts",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "apply_locale_screenshots",
    {
      title: "Apply Per-Language Screenshots",
      description:
        "Assigns language-specific screenshot assets to existing translated device frames. Sources are locale folders, per-language paths or a shared path list. Assignment follows document order; unfilled frames retain their images and excess sources are reported. Preview mode returns assignments without saving. Apply mode replaces only the targeted translation images.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        variantId: z.string().uuid().describe("Screenshot variant to update."),
        languages: z
          .array(z.string())
          .max(51)
          .optional()
          .describe(
            "Translations to update; defaults to every language the source covers.",
          ),
        deviceType: z.enum(["mobile", "tablet", "desktop"]).default("mobile"),
        platform: z.enum(["ios", "android", "both"]).default("both"),
        localeFolders: z.record(z.string(), z.string().uuid()).optional(),
        screenshotPathsByLanguage: z
          .record(z.string(), z.array(z.string()).max(500))
          .optional(),
        screenshotPaths: z.array(z.string()).min(1).max(50).optional(),
        preview: z
          .boolean()
          .optional()
          .describe("Return the frame assignments without saving."),
      }),
    },
    async (args) => {
      try {
        const sources = [
          args.localeFolders,
          args.screenshotPathsByLanguage,
          args.screenshotPaths,
        ].filter(Boolean).length;
        if (sources !== 1)
          throw new Error(
            "Provide exactly one of localeFolders, screenshotPathsByLanguage or screenshotPaths",
          );
        const result = await client.bulkApplyScreenshots({
          projectId: args.projectId,
          targets: [
            {
              variantId: args.variantId,
              ...(args.languages?.length ? { languages: args.languages } : {}),
            },
          ],
          deviceType: args.deviceType,
          platform: args.platform,
          ...(args.localeFolders ? { localeFolders: args.localeFolders } : {}),
          ...(args.screenshotPathsByLanguage
            ? { screenshotPathsByLanguage: args.screenshotPathsByLanguage }
            : {}),
          ...(args.screenshotPaths
            ? { screenshotPaths: args.screenshotPaths }
            : {}),
          preview: Boolean(args.preview),
        });
        if (args.preview) {
          const previews = (result.previews ?? []).map(
            (item: {
              language: string;
              assignments?: Record<string, string | null>;
              assets?: Array<{ path: string }>;
            }) => ({
              language: item.language,
              images: (item.assets ?? []).map((asset) => asset.path),
              frameAssignments: item.assignments ?? {},
            }),
          );
          return ok(
            { previews },
            previews.length
              ? "Preview of per-language frame assignments (nothing saved)"
              : "No translation matched these languages and source",
          );
        }
        return ok(
          result,
          `Updated ${result.translationsUpdated ?? 0} translations. Inspect each language in the widget with preview_layout.`,
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "sync_layout",
    {
      title: "Sync Layout to Translations",
      description:
        "Copies a screenshot variant's source-language design to its other languages while retaining translated text and language-specific screenshots. Existing language-specific design tweaks are replaced. Optional missing-image fill and changed-text translation are supported.",
      inputSchema: z.object({
        generationId: z.string().uuid(),
        variantId: z.string().uuid().optional(),
        fillMissingImages: z.boolean().optional(),
        translateChangedText: z.boolean().optional(),
      }),
    },
    async (args, ctx) => {
      const stopHeartbeat = startProgressHeartbeat(
        ctx,
        "Syncing the layout to every translation…",
      );
      try {
        return ok(
          await client.syncLayoutTranslations(args),
          "Synced the source layout to the other languages",
        );
      } catch (error) {
        return fail(error);
      } finally {
        stopHeartbeat();
      }
    },
  );
}
