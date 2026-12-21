import { previewChecks } from "./design-review.js";
import { previewAdvice } from "./session-preview.js";
import {
  browserPreviewInstructions,
  browserPreviewLink,
  browserPreviewOption,
  layoutReview,
  layoutReviewInstructions,
  layoutReviewOption,
} from "./review-snapshot.js";
import {
  compactLayout,
  draftSchema,
  expandComposition,
} from "./screenshot-composition.js";
import { ToolInputError } from "../telemetry.js";
import { createHash } from "node:crypto";
import { packCatalogPayload } from "../ui/catalog-payload.js";
import { LAYOUT_RESULT_URI } from "../ui/layout-result.js";
import { pickerToolMeta } from "../ui/picker-resource.js";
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
  draft: draftRef.optional(),
  browserPreview: browserPreviewOption,
  review: layoutReviewOption,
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

export function registerScreenshotExtraTools(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  server.registerTool(
    "preview_screenshot_set",
    {
      title: "Inspect screenshot set",
      description:
        "Render a stitched low-resolution JPEG directly in chat for visual revisions, including panoramas and overflowing devices. Saved variant, draft or layout. Up to ten screens in design order. Includes a preview gallery in compatible clients. No save or export credit required. Subject to preview limits. If pending, call again with only projectId and previewId.",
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
    async ({ draft, layout, previewId, ...args }, ctx) => {
      const stop = startProgressHeartbeat(ctx, "Rendering screenshot preview…");
      try {
        if (
          [draft, layout, previewId, args.variantId].filter(Boolean).length >
            1 ||
          (previewId && Object.keys(args).some((k) => k !== "projectId")) ||
          (args.screens && new Set(args.screens).size !== args.screens.length)
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Choose one layout, draft or variant and distinct screens. Resume with only projectId and previewId.",
          );
        if (draft) layout = await loadDraft(client, args.projectId, draft);
        if (layout && "composition" in layout) {
          const expanded = await expandComposition(client, layout, {
            device: args.device,
            platform: args.platform,
          });
          layout = expanded.layout;
          args.platform = expanded.platform;
          args.device = expanded.device;
        }
        const deadline = Date.now() + 18000;
        let id = previewId;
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
              "The dashboard did not return a server preview. Use preview_layout for a client preview.",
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
              structuredContent: { success: true, data: { status: "ready", screens: result.screens, ...(layout ? previewChecks(layout, result.screens) : {}) } },
              content: [
                { type: "image" as const, mimeType: "image/jpeg", data: image },
                {
                  type: "text" as const,
                  text:
                    "Preview of screens " +
                    result.screens.map((i) => i + 1).join(", ") +
                    " in design order. No export or design change. Inspect the JPEG at store size. Check line breaks, clearance around text, phone edges, crop alignment and seams. For design requests, fix concrete defects in the draft and recheck the affected panels before presenting. Preserve intentional crops and untouched panels. Gallery visibility depends on the host. Do not invent image links.",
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
          if (Date.now() >= deadline)
            return ok(
              { status: "pending", projectId: args.projectId, previewId: id },
              "Call preview_screenshot_set again with projectId and previewId only. Wait for the JPEG before approving.",
            );
          await new Promise((resolve) => setTimeout(resolve, 2500));
        }
      } catch (error) {
        return fail(error);
      } finally {
        stop();
      }
    },
  );

  server.registerTool(
    "preview_layout",
    {
      title: "Preview Screenshots",
      _meta: pickerToolMeta(LAYOUT_RESULT_URI),
      description:
        "Prepares a saved screenshot variant or an unsaved draft for low-resolution rendering in the client widget. Requires project access. With review:true, returns a reference for visual inspection of the client image. Use browserPreview:true instead for a private single-use browser link without a widget. No server rendering, saves or exports.",
      inputSchema: previewSchema,
    },
    async ({ review, ...args }) => {
      try {
        if (args.draft) {
          if (args.layout || args.variantId)
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              "Choose only one draft, layout or variant.",
            );
          args.layout = await loadDraft(client, args.projectId, args.draft);
          delete args.draft;
        }
        if (review && args.browserPreview)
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
        const draft = !!args.layout;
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
        if (args.browserPreview) {
          return ok(
            {
              ...browserPreviewLink(client, result.browserPreview),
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
        }
        const key =
          result.formatId ??
          (result.device === "phone" ? "mobile" : result.device);
        const params = new URLSearchParams({
          projectId: args.projectId,
          language: result.language,
          device: result.device,
        });
        if (result.variantId) params.set("variantId", result.variantId);
        if (result.formatId) params.set("format", result.formatId);
        const editorUrl = draft
          ? undefined
          : client.credentials.baseUrl + "/editor?" + params;
        const previewTarget = draft
          ? undefined
          : {
              generationId: args.projectId,
              variantId: result.variantId,
              language: result.language,
              previewLayout: key,
              previewScreens: result.screens,
              ...(result.size !== "canvas"
                ? { platform: result.platform, displaySize: result.size }
                : {}),
            };
        const handoff = review ? layoutReview(args.projectId) : undefined;
        const layoutResult = previewPayload(result, handoff, editorUrl);
        const message = [
          draft
            ? "Unsaved draft prepared. Nothing was saved."
            : "Saved layout prepared for client preview.",
          assetIssues.length
            ? `NOT READY: ${assetIssues.length} referenced asset(s) are missing and will render blank (${assetIssues.slice(0, 3).join("; ")}). Fix them before any visual approval.`
            : "",
          warnings.length
            ? `Configuration warnings: ${warnings.slice(0, 4).join(" ")}`
            : "",
          handoff
            ? layoutReviewInstructions
            : "Inspect the image in context if available. Use view_review_snapshot for a supplied snapshotId. Do not wait for a follow-up or claim an unseen image was reviewed.",
          editorUrl ? "Open the saved design in the editor: " + editorUrl : "",
        ]
          .filter(Boolean)
          .join(" ");
        return {
          _meta: { layoutResult },
          content: [
            {
              type: "text" as const,
              text: handoff
                ? message + "\n\n" + JSON.stringify({ review: handoff.review })
                : message,
            },
          ],
          structuredContent: {
            success: true,
            message,
            data: {
              draft,
              ...(handoff ? { review: handoff.review } : {}),
              editorUrl,
              previewTarget,
              screens: result.screens,
              screenCount: count,
              device: result.device,
              platform: result.platform,
              language: result.language,
              size: result.size,
              ...readiness,
            },
          },
        };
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

export function previewPayload(
  result: Awaited<ReturnType<AppLaunchFlowClient["prepareScreenshotPreview"]>>,
  handoff?: ReturnType<typeof layoutReview>,
  editorUrl?: string,
) {
  const key =
    result.formatId ?? (result.device === "phone" ? "mobile" : result.device);
  return packCatalogPayload({
    previewReview: handoff?.widget,
    mode: result.draft ? "draft" : "current",
    revision: createHash("sha256")
      .update(JSON.stringify(result.clientLayout))
      .digest("hex"),
    projectId: result.projectId,
    language: result.language,
    variantId: result.variantId ?? "draft",
    editorUrl,
    previewScreens: result.screens,
    layouts: { [key]: result.clientLayout },
  });
}
