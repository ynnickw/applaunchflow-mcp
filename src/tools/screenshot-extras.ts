import { ToolInputError } from "../telemetry.js";
import { createHash } from "node:crypto";
import { packCatalogPayload } from "../ui/catalog-payload.js";
import { LAYOUT_RESULT_URI } from "../ui/layout-result.js";
import { pickerToolMeta } from "../ui/picker-resource.js";
import { Buffer } from "node:buffer";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { upstreamSignal } from "../request-context.js";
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

const MAX_PREVIEW_IMAGE_BYTES = 6 * 1024 * 1024;

async function fetchPreviewImage(url: string): Promise<Buffer> {
  const response = await fetch(url, {
    redirect: "error",
    signal: upstreamSignal(30_000),
  });
  if (!response.ok)
    throw new Error(
      `Could not download the rendered preview (${response.status})`,
    );
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength > MAX_PREVIEW_IMAGE_BYTES)
    throw new Error("Rendered preview image is unexpectedly large");
  return bytes;
}

const previewOptions = {
  projectId: z.string().uuid(),
  language: z
    .string()
    .optional()
    .describe(
      "Translation language; defaults to the project's source language.",
    ),
  device: z.enum(["phone", "tablet", "desktop"]).optional(),
  platform: z
    .enum(["ios", "android"])
    .optional()
    .describe(
      "Store look (device frame, Android size); defaults to the project platform.",
    ),
  displaySize: z.enum(PREVIEW_DISPLAY_SIZES).optional(),
  screens: z
    .array(z.number().int().min(0))
    .min(1)
    .max(10)
    .optional()
    .describe("Screen indexes (0-based). Defaults to every screen."),
  maxEdge: z
    .number()
    .int()
    .min(200)
    .max(1600)
    .optional()
    .describe(
      "Maximum image edge in pixels (200–1600, default 1024). Smaller canvases retain their size. Free previews above 256px have a watermark.",
    ),
};

const draftPreviewSchema = z
  .strictObject({
    ...previewOptions,
    platform: previewOptions.platform.describe(
      "Store platform. Defaults to the platform in the draft.",
    ),
    layout: z
      .object({
        template: z.string().min(1),
        platform: z.enum(["ios", "android", "both"]),
        canvasWidth: z.number().int().positive(),
        canvasHeight: z.number().int().positive(),
        backgroundColor: z.string().min(1),
        screens: z.array(z.record(z.string(), z.unknown())).min(1),
      })
      .passthrough()
      .describe(
        "Complete screenshot Layout for one device. Preserve all screens for overflow and panoramas. Use project-relative asset paths, modern 3D or calibrated handheld devices, or frameless UI.",
      ),
  })
  .superRefine(({ screens, layout }, ctx) => {
    if (
      (!screens && layout.screens.length > 10) ||
      screens?.some((i) => i >= layout.screens.length)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["screens"],
        message: "Select one to ten zero-based indexes within the draft.",
      });
    }
  });

/**
 * Screenshot-editor tools that close the loop for agents without an editor
 * widget: rendered previews, the font catalog, per-locale screenshot
 * application and layout sync without translation.
 */
export function registerScreenshotExtraTools(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  async function renderPreview(
    args: Record<string, unknown>,
    ctx: Parameters<typeof startProgressHeartbeat>[0],
  ) {
    const stopHeartbeat = startProgressHeartbeat(
      ctx,
      "Rendering screenshot preview…",
    );
    try {
      const result = await client.previewScreenshots({
        ...args,
        format: "jpeg",
      });
      const draft = "layout" in args;
      if (draft && (result.draft !== true || result.variantId != null)) {
        throw new Error(
          "The dashboard did not return a draft preview. No design was saved.",
        );
      }
      const images = await Promise.all(
        result.images.map(async (image) => ({
          ...image,
          data: (await fetchPreviewImage(image.url)).toString("base64"),
        })),
      );
      const summary = {
        projectId: result.projectId,
        ...(draft ? { draft: true } : { variantId: result.variantId }),
        language: result.language,
        platform: result.platform,
        device: result.device,
        size: result.size,
        canvasSize: `${result.renderedWidth}x${result.renderedHeight}`,
        ...(!draft && {
          renderedSize: `${result.renderedWidth}x${result.renderedHeight}`,
        }),
        imageSizes: images.map(({ width, height }) => `${width}x${height}`),
        requestedMaxEdge: args.maxEdge ?? 1024,
        effectiveMaxEdge:
          result.effectiveMaxEdge ??
          (images[0] && Math.max(images[0].width, images[0].height)),
        watermarked: result.watermarked,
        screenCount: result.screenCount,
        screens: images.map((image) => image.screenIndex),
        renderMs: result.renderMs,
      };
      return {
        content: [
          {
            type: "text" as const,
            text: [
              ...(draft
                ? ["Unsaved draft. No variant or export was created."]
                : []),
              `Rendered ${images.length} of ${result.screenCount} screens (${result.platform} ${result.device}, ${result.size}, ${result.language}). Images follow in screen order; inspect them before describing the result.`,
              ...(result.watermarked
                ? [
                    "These inspection images include a preview watermark. It does not appear in exports.",
                  ]
                : []),
              JSON.stringify(summary),
            ].join("\n"),
          },
          ...images.flatMap((image) => [
            {
              type: "text" as const,
              text: `Screen ${image.screenIndex} · ${image.width}×${image.height} px`,
            },
            {
              type: "image" as const,
              data: image.data,
              mimeType: image.mimeType,
            },
          ]),
        ],
      };
    } catch (error) {
      return fail(error);
    } finally {
      stopHeartbeat();
    }
  }

  server.registerTool(
    "preview_layout_local",
    {
      title: "Preview Draft on Device",
      _meta: pickerToolMeta(LAYOUT_RESULT_URI),
      description:
        "Shows an unsaved screenshot draft in a low-resolution client widget. The dashboard checks project access, validates the draft and signs assets. The host draws up to six screens without a server render, export or save. Requires a widget-capable host.",
      inputSchema: z.strictObject({
        projectId: previewOptions.projectId,
        language: previewOptions.language,
        platform: draftPreviewSchema.shape.platform,
        device: previewOptions.device,
        displaySize: previewOptions.displaySize,
        layout: draftPreviewSchema.shape.layout,
        screens: z
          .array(z.number().int().nonnegative())
          .min(1)
          .max(6)
          .optional()
          .describe(
            "Zero-based positions in design order. Defaults to the first six.",
          ),
      }),
    },
    async (args) => {
      try {
        const screens =
          args.screens ?? args.layout.screens.slice(0, 6).map((_, i) => i);
        if (
          new Set(screens).size !== screens.length ||
          screens.some((i) => i >= args.layout.screens.length)
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Choose distinct positions within the draft.",
          );
        const result = await client.previewScreenshots({
          ...args,
          screens,
          clientPreview: true,
        });
        if (
          result.draft !== true ||
          result.variantId !== null ||
          !result.clientLayout ||
          result.projectId !== args.projectId ||
          !result.screens?.length
        )
          throw new Error(
            "The dashboard could not prepare the client preview. Nothing was saved.",
          );
        const device = result.device === "phone" ? "mobile" : result.device;
        const layoutResult = packCatalogPayload({
          mode: "draft",
          revision: createHash("sha256")
            .update(JSON.stringify(result.clientLayout))
            .digest("hex"),
          projectId: args.projectId,
          language: result.language,
          variantId: "draft",
          previewScreens: result.screens,
          layouts: { [device]: result.clientLayout },
        });
        const message =
          "Unsaved draft prepared for local inspection. No server preview used. Inspect the widget snapshot with view_review_snapshot when available. No design was saved.";
        return {
          _meta: { layoutResult },
          content: [{ type: "text" as const, text: message }],
          structuredContent: {
            success: true,
            message,
            data: {
              draft: true,
              screens: result.screens,
              device: result.device,
              platform: result.platform,
              language: result.language,
            },
          },
        };
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "preview_layout",
    {
      title: "Preview Draft Layout",
      description:
        "Renders a complete unsaved screenshot layout as inline images using the daily server preview allowance. Requires project access for assets and fonts. Uses the authored canvas unless a display size is specified. No variant, translation, save or export credit is required. Temporary preview images and normal preview limits apply.",
      inputSchema: draftPreviewSchema,
    },
    renderPreview,
  );

  server.registerTool(
    "preview_screenshots",
    {
      title: "Preview Rendered Screenshots",
      description:
        "Uses the daily server preview allowance to render selected screens of a saved screenshot variant as inspection images using the export renderer. Intended as a fallback for hosts without client preview widgets or when verifying specific store display sizes. Supports one platform, device, size and language per request, including independent phone formats. At most ten screens. Images can be downscaled and are not store-delivery exports. Does not change saved designs.",
      inputSchema: z.object({
        ...previewOptions,
        variantId: z
          .string()
          .uuid()
          .optional()
          .describe("Screenshot variant; defaults to the active one."),
      }),
    },
    renderPreview,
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
          // Signed preview layouts are large; summarize the assignments.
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
          `Updated ${result.translationsUpdated ?? 0} translations. Inspect each language in the widget with get_layout and previewOnly:true.`,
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
