import { McpServer } from "@modelcontextprotocol/server";
import { CURRENT_LAYOUT_REVIEW_GUIDANCE } from "../result-review-guidance.js";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { listPublicTemplateIds } from "../catalog.js";
import {
  buildSocialTemplateGalleryUrl,
  decorateSocialTemplatePayload,
  SOCIAL_FORMATS,
  type SocialFormat,
} from "../social-template-previews.js";
import {
  fail,
  ok,
  openUrl,
  resolveRequestedTemplateIds,
  startProgressHeartbeat,
} from "./utils.js";
import {
  createSocialGraphicsPickerResult,
  SOCIAL_GRAPHICS_PICKER_URI,
} from "../ui/social-graphics-picker.js";
import { pickerToolMeta } from "../ui/picker-resource.js";
import {
  graphicsResultMetadata,
  LAYOUT_RESULT_URI,
} from "../ui/layout-result.js";

const MAX_INLINE_PREVIEWS = 6;

const graphicsLanguageSchema = z
  .string()
  .trim()
  .min(2)
  .max(16)
  .regex(
    /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/,
    "Use a language code such as de or pt-BR",
  )
  .optional()
  .describe(
    "Graphics language (e.g. de, pt-BR). Omit for the source language. Use list_translations with target graphics for the saved languages and translate_content to add one.",
  );

type SocialTemplateCatalogPayload = {
  templates: Array<{
    id: string;
    name: string;
    description?: string | null;
    previewUrls: Record<SocialFormat, string>;
    previewResourceUris: Record<SocialFormat, string>;
    formats?: Array<{
      id: SocialFormat;
      label: string;
      width: number;
      height: number;
      ratioLabel?: string;
      groups?: string[];
      opaqueExport?: "png" | "jpeg";
      nativeExportOnly?: boolean;
      maxFileSizeKb?: number;
    }>;
  }>;
};

function buildGraphicsEditorUrl(
  client: AppLaunchFlowClient,
  args: {
    generationId: string;
    variantId?: string;
    format?: SocialFormat;
    language?: string;
  },
): string {
  const params = new URLSearchParams({ projectId: args.generationId });
  if (args.variantId) {
    params.set("variantId", args.variantId);
  }
  if (args.format) {
    params.set("format", args.format);
  }
  if (args.language) {
    params.set("language", args.language);
  }
  return `${client.credentials.baseUrl}/graphics?${params.toString()}`;
}

export function registerGraphicsTools(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  server.registerTool(
    "prepare_social_graphics_styles",
    {
      title: "Prepare Personalized Social Graphics Styles",
      description:
        "Generates or reuses personalized layout candidates across supported social, store-creative and ad formats. Returns a catalogKey, templateIds and galleryUrl for cached picker display. Matching app context and screenshot paths reuse cached candidates. Preparation does not create a variant or open a picker.",
      inputSchema: z
        .object({
          generationId: z.string().uuid(),
          selectedScreenshotPaths: z
            .array(z.string().min(1))
            .min(1)
            .max(7)
            .refine((paths) => new Set(paths).size === paths.length, {
              message: "Screenshot paths must be unique",
            })
            .describe(
              "1-7 unique project-relative paths for app_store_header; 3-7 for other formats. Use paths from list_media kind source_screenshots, in story order.",
            ),
          primaryFormat: z
            .enum(SOCIAL_FORMATS)
            .optional()
            .describe("Format to preview first. Defaults to og."),
        })
        .refine(
          (args) =>
            args.selectedScreenshotPaths.length >=
            (args.primaryFormat === "app_store_header" ? 1 : 3),
          {
            message:
              "Select at least 3 screenshots, or at least 1 for app_store_header.",
            path: ["selectedScreenshotPaths"],
          },
        ),
    },
    async (
      { generationId, selectedScreenshotPaths, primaryFormat = "og" },
      ctx,
    ) => {
      const stopHeartbeat = startProgressHeartbeat(
        ctx,
        "Preparing personalized social graphics across every format…",
      );
      try {
        const result = await client.generateGraphics({
          generationId,
          selectedScreenshotPaths,
          primaryFormat,
          previewAllTemplates: true,
        });
        const templateIds = listPublicTemplateIds(result.templatePayloads);
        if (!result.catalogKey || templateIds.length === 0) {
          throw new Error(
            "The social graphics catalog response did not include a cache key and templates",
          );
        }
        const galleryUrl = buildSocialTemplateGalleryUrl(
          client.credentials.baseUrl,
          {
            format: primaryFormat,
            templateIds,
            generationId,
            catalogKey: result.catalogKey,
            applySelection: true,
          },
        );
        return ok(
          {
            generationId,
            catalogKey: result.catalogKey,
            primaryFormat,
            templateIds,
            galleryUrl,
            displayTool: "browse_social_templates",
            cacheHit: result.cacheHit === true,
            formats: [...SOCIAL_FORMATS],
            selectedScreenshotPaths,
          },
          result.cacheHit
            ? "Reused personalized social graphics catalog"
            : "Prepared personalized social graphics catalog",
        );
      } catch (error) {
        return fail(error);
      } finally {
        stopHeartbeat();
      }
    },
  );

  server.registerTool(
    "apply_social_graphics_style",
    {
      title: "Apply Personalized Social Graphics Style",
      description:
        "Creates a new social-graphics variant from a prepared catalog and selected style. Includes all supported formats, reuses cached layouts without another generation and returns the graphics editor link.",
      _meta: {
        ui: { visibility: ["model", "app"] },
        "openai/widgetAccessible": true,
      },
      inputSchema: z.object({
        generationId: z.string().uuid(),
        catalogKey: z.string().min(1).max(128),
        templateId: z.string().min(1),
        primaryFormat: z
          .enum(SOCIAL_FORMATS)
          .optional()
          .describe("Format to show first in the editor. Defaults to og."),
        paletteMode: z
          .enum(["v1", "v2"])
          .optional()
          .describe(
            "Color palette variant. v1 is the original palette; v2 uses stronger color separation. Defaults to v1.",
          ),
      }),
    },
    async (
      {
        generationId,
        catalogKey,
        templateId,
        primaryFormat = "og",
        paletteMode = "v1",
      },
      ctx,
    ) => {
      try {
        const result = await client.applyGraphicsTemplate({
          generationId,
          catalogKey,
          templateId,
          primaryFormat,
          paletteMode,
        });
        const editorUrl = buildGraphicsEditorUrl(client, {
          generationId,
          variantId: result.variantId,
          format: primaryFormat,
        });
        await openUrl(
          server,
          editorUrl,
          "Opening the selected personalized social graphics style in the editor.",
          { signal: ctx.mcpReq.signal },
        );
        return {
          content: [
            {
              type: "text" as const,
              text: [
                `Applied social graphics style ${templateId} across all supported formats without another AI generation.`,
                `Editor URL: ${editorUrl}`,
                "IMPORTANT: Paste this exact editor URL in the reply so the user can open it.",
              ].join("\n"),
            },
          ],
          structuredContent: {
            success: true,
            data: {
              generationId,
              variantId: result.variantId,
              templateId,
              primaryFormat,
              formats: [...SOCIAL_FORMATS],
              editorUrl,
            },
            message: "Applied personalized social graphics style",
          },
        };
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "browse_social_templates",
    {
      title: "Browse & Select Social Template",
      description:
        "Displays the cached social-style picker and returns its gallery URL and format specifications. A project plus prepared catalogKey enables personalized V1/V2 previews; without a catalog it provides static discovery. This read never generates options, applies a style or creates a variant.",
      inputSchema: z.object({
        format: z
          .enum(SOCIAL_FORMATS)
          .optional()
          .describe(
            "Which social format the gallery should preview first. Defaults to 'og'.",
          ),
        templateIds: z
          .array(z.string())
          .optional()
          .describe("Optional subset of social template ids to show."),
        selectedTemplateId: z
          .string()
          .optional()
          .describe("Optional template id to highlight in the gallery."),
        title: z
          .string()
          .optional()
          .describe("Optional gallery heading, for example the project name."),
        generationId: z
          .string()
          .uuid()
          .optional()
          .describe(
            "Project UUID from prepare_social_graphics_styles. Pass together with catalogKey to show the real personalized previews.",
          ),
        catalogKey: z
          .string()
          .min(1)
          .max(128)
          .optional()
          .describe(
            "Catalog key from prepare_social_graphics_styles. Pass together with generationId.",
          ),
      }),
      _meta: pickerToolMeta(SOCIAL_GRAPHICS_PICKER_URI),
    },
    async (
      {
        format = "og",
        templateIds,
        selectedTemplateId,
        title,
        generationId,
        catalogKey,
      },
      ctx,
    ) => {
      try {
        if (Boolean(generationId) !== Boolean(catalogKey)) {
          return fail(
            new Error(
              "generationId and catalogKey must be passed together to open personalized previews.",
            ),
          );
        }
        const payload = decorateSocialTemplatePayload(
          await client.listSocialTemplates(),
          client.credentials.baseUrl,
        ) as SocialTemplateCatalogPayload;
        const availableIds = new Set(payload.templates.map((t) => t.id));
        const resolved = resolveRequestedTemplateIds({
          requestedIds: templateIds,
          availableIds,
          toolName: "browse_social_templates",
          templateKind: "social template ids",
          registryKind: "social template registry",
          prepareToolName: "prepare_social_graphics_styles",
        });
        if (!resolved.ok) {
          return fail(resolved.error);
        }
        const { filteredTemplateIds } = resolved;

        const galleryUrl = buildSocialTemplateGalleryUrl(
          client.credentials.baseUrl,
          {
            format,
            templateIds:
              filteredTemplateIds.length > 0 ? filteredTemplateIds : undefined,
            selectedTemplateId:
              selectedTemplateId && availableIds.has(selectedTemplateId)
                ? selectedTemplateId
                : undefined,
            title,
            generationId,
            catalogKey,
            applySelection: Boolean(generationId && catalogKey),
          },
        );

        const templateSummaries = payload.templates
          .filter(
            (template) =>
              filteredTemplateIds.length === 0 ||
              filteredTemplateIds.includes(template.id),
          )
          .map((template) => ({
            id: template.id,
            name: template.name,
            ...(template.description
              ? { description: template.description }
              : {}),
          }));
        const formats = (payload.templates[0]?.formats ?? []).map(
          (definition) => ({
            id: definition.id,
            label: definition.label,
            width: definition.width,
            height: definition.height,
            groups: definition.groups ?? [],
            ...(definition.opaqueExport
              ? { opaqueExport: definition.opaqueExport }
              : {}),
            ...(definition.maxFileSizeKb
              ? { maxFileSizeKb: definition.maxFileSizeKb }
              : {}),
          }),
        );

        const pickerResult =
          generationId && catalogKey
            ? await createSocialGraphicsPickerResult(client, {
                generationId,
                catalogKey,
                primaryFormat: format,
                templateIds: filteredTemplateIds,
                selectedTemplateId,
                title,
              })
            : undefined;
        const opened = await openUrl(
          server,
          galleryUrl,
          generationId && catalogKey
            ? "Choose a personalized social-graphics style, then create the new variant in the editor."
            : "Browse social-graphics styles in AppLaunchFlow.",
          { signal: ctx.mcpReq.signal },
        );
        return {
          _meta: pickerResult?._meta || {
            socialGraphicsPicker: { mode: "discovery", galleryUrl },
          },
          content: [
            {
              type: "text" as const,
              text: [
                opened
                  ? "Opened the social template gallery in the browser."
                  : pickerResult
                    ? "Choose a social graphics style in the picker."
                    : "Browse social graphics styles in the gallery.",
                `Social template gallery URL: ${galleryUrl}`,
                generationId && catalogKey
                  ? "The gallery shows the personalized renders. Confirming a style creates the variant across all supported formats and opens the graphics editor directly."
                  : "Static discovery mode copies the chosen template id.",
                `Templates: ${templateSummaries.map((t) => `${t.id} (${t.name})`).join(", ")}`,
                `Formats (id WxH, export): ${formats
                  .map(
                    (f) =>
                      `${f.id} ${f.width}x${f.height}${f.opaqueExport ? ` ${f.opaqueExport.toUpperCase()} only, no alpha` : ""}${f.maxFileSizeKb ? ` <=${f.maxFileSizeKb}KB` : ""}`,
                  )
                  .join("; ")}`,
              ].join("\n"),
            },
          ],
          structuredContent: {
            success: true,
            data: {
              galleryUrl,
              userFacingUrl: galleryUrl,
              format,
              templateIds:
                pickerResult?.structuredContent.data.templateIds ??
                filteredTemplateIds,
              templates: templateSummaries,
              formats,
              browserOpened: opened,
              personalized: Boolean(generationId && catalogKey),
            },
            message: "Prepared social template gallery",
          },
        };
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "get_graphics",
    {
      title: "Get Social Graphics",
      _meta: pickerToolMeta(LAYOUT_RESULT_URI),
      description:
        "Returns the saved social graphics layouts of one variant and language, with the primary format, the available languages and a rendered preview in clients that show widgets. Formats that are only derived from the primary format are absent. Read-only.",
      inputSchema: z.object({
        generationId: z.string().uuid(),
        variantId: z.string().uuid().optional(),
        language: graphicsLanguageSchema,
      }),
    },
    async ({ generationId, variantId, language }) => {
      try {
        const result = await client.getGraphics(
          generationId,
          variantId,
          language,
        );
        const editorUrl = buildGraphicsEditorUrl(client, {
          generationId,
          variantId: result?.variantId ?? variantId,
          format: result?.socialPrimaryFormat,
          language,
        });
        const formats = Array.isArray(result?.graphics)
          ? result.graphics
              .map((item: { format?: string }) => item.format)
              .filter(
                (format: unknown): format is string =>
                  typeof format === "string",
              )
          : [];
        if (result?.socialPrimaryFormat) {
          formats.sort(
            (a: string, b: string) =>
              Number(b === result.socialPrimaryFormat) -
              Number(a === result.socialPrimaryFormat),
          );
        }
        const metadata = formats.length
          ? graphicsResultMetadata(
              result,
              generationId,
              formats,
              editorUrl,
            )
          : undefined;
        return {
          ...(metadata ? { _meta: metadata } : {}),
          content: [
            {
              type: "text" as const,
              text: [
                "Fetched social graphics.",
                metadata ? CURRENT_LAYOUT_REVIEW_GUIDANCE : null,
                `Editor URL: ${editorUrl}`,
                "Editing requires an authoring connection.",
              ]
                .filter(Boolean)
                .join("\n"),
            },
          ],
          structuredContent: {
            success: true,
            data: { ...result, editorUrl },
            message: "Fetched social graphics",
          },
        };
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "translate_graphics",
    {
      title: "Translate Social Graphics",
      description:
        "Creates or refreshes translated social-graphics layouts in the requested languages using text translation. Existing target-language edits can be overwritten. Subject to the account's translation allowances.",
      inputSchema: z.object({
        generationId: z.string().uuid(),
        variantId: z
          .string()
          .uuid()
          .optional()
          .describe(
            "Variant to translate. Defaults to the active graphics variant.",
          ),
        targetLanguages: z
          .array(z.string().trim().min(2).max(16))
          .min(1)
          .max(20)
          .describe(
            "Language codes, e.g. ['de','ja','pt-BR']. Unsupported codes are rejected with the list of issues.",
          ),
      }),
    },
    async (args, ctx) => {
      const stopHeartbeat = startProgressHeartbeat(
        ctx,
        "Translating social graphics…",
      );
      try {
        const result = await client.translateGraphics(args);
        return ok(
          {
            ...result,
            editorUrl: buildGraphicsEditorUrl(client, {
              generationId: args.generationId,
              variantId: result?.variantId ?? args.variantId,
            }),
          },
          "Translated social graphics",
        );
      } catch (error) {
        return fail(error);
      } finally {
        stopHeartbeat();
      }
    },
  );

  server.registerTool(
    "list_graphics_translations",
    {
      title: "List Social Graphics Languages",
      description:
        "Lists source and available translation languages for a social-graphics variant. Read-only.",
      inputSchema: z.object({
        generationId: z.string().uuid(),
        variantId: z.string().uuid().optional(),
      }),
    },
    async ({ generationId, variantId }) => {
      try {
        return ok(
          await client.listGraphicsTranslations(generationId, variantId),
          "Fetched social graphics languages",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "transform_graphics",
    {
      title: "Sync Social Graphics Formats",
      description:
        "Recomposes the listed formats from the saved syncFrom format and replaces their layouts, including custom work. Omitting formats rebuilds all other formats.",
      inputSchema: z
        .strictObject({
          generationId: z.string().uuid(),
          variantId: z.string().uuid().optional(),
          language: graphicsLanguageSchema,
          syncFrom: z.enum(SOCIAL_FORMATS).describe("Source format."),
          formats: z
            .array(z.enum(SOCIAL_FORMATS))
            .min(1)
            .max(SOCIAL_FORMATS.length)
            .refine((formats) => new Set(formats).size === formats.length, {
              message: "Select each destination format only once.",
            })
            .optional()
            .describe(
              "Formats to rebuild, without the source. Omit to rebuild every other format.",
            ),
        })
        .refine((args) => !args.formats?.includes(args.syncFrom), {
          message: "Exclude the syncFrom source from destination formats.",
          path: ["formats"],
        }),
    },
    async (args) => {
      try {
        const { graphics: _graphics, ...summary } =
          await client.transformGraphics({ ...args, operations: [] });
        const updated: SocialFormat[] = summary.updatedFormats ?? [];
        return ok(
          {
            ...summary,
            editorUrl: buildGraphicsEditorUrl(client, {
              generationId: args.generationId,
              variantId: summary.variantId ?? args.variantId,
              format: args.syncFrom,
              language: args.language,
            }),
          },
          `Rebuilt ${updated.length} formats: ${updated.join(", ")}. Open one with open_design kind graphics and look at it with preview_design.`,
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "update_graphics_settings",
    {
      title: "Update Social Graphics Settings",
      description:
        "Changes variant-wide graphics settings. primaryFormat changes the default format across languages. Platform switching updates device frames/models and single-store badges across saved formats and languages; on a single-platform project it also changes the project platform shared by the screenshot editor.",
      inputSchema: z
        .object({
          generationId: z.string().uuid(),
          variantId: z.string().uuid().optional(),
          primaryFormat: z.enum(SOCIAL_FORMATS).optional(),
          platform: z.enum(["ios", "android"]).optional(),
        })
        .refine((args) => args.primaryFormat || args.platform, {
          message: "Pass primaryFormat, platform, or both.",
          path: ["primaryFormat"],
        }),
    },
    async (args) => {
      try {
        const result = await client.updateGraphicsSettings(args);
        return ok(
          {
            ...result,
            editorUrl: buildGraphicsEditorUrl(client, {
              generationId: args.generationId,
              variantId: result?.variantId ?? args.variantId,
              format: args.primaryFormat,
            }),
          },
          "Updated social graphics settings",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "render_graphics",
    {
      title: "Render Social Graphics",
      description:
        "Server-renders saved or derived social/store-creative layouts deterministically. Preview mode is a fallback for hosts without client preview widgets or specific format checks and does not consume export allowance. Export mode uses export allowance and returns native-size artifacts with required opacity, file type and file-size limits, plus ZIP output where applicable. Download links are short-lived. Does not modify saved layouts.",
      inputSchema: z.object({
        generationId: z.string().uuid(),
        variantId: z.string().uuid().optional(),
        formats: z
          .array(z.enum(SOCIAL_FORMATS))
          .min(1)
          .max(SOCIAL_FORMATS.length),
        languages: z
          .array(z.string().trim().min(2).max(16))
          .min(1)
          .max(10)
          .optional()
          .describe("Saved graphics languages. Default: the source language."),
        platform: z.enum(["ios", "android"]).optional(),
        mode: z.enum(["preview", "export"]).default("preview"),
      }),
    },
    async ({ mode, ...args }, ctx) => {
      const stopHeartbeat = startProgressHeartbeat(
        ctx,
        mode === "export"
          ? "Rendering social graphics for export…"
          : "Rendering social graphics previews…",
      );
      try {
        const result = await client.renderGraphics(mode, args);
        const rendered: Array<any> = result.graphics ?? [];
        const images: Array<{ type: "image"; data: string; mimeType: string }> =
          [];
        for (const graphic of rendered.slice(0, MAX_INLINE_PREVIEWS)) {
          try {
            const bytes = await client.fetchArtifactBytes(graphic.preview.url);
            images.push({
              type: "image",
              data: bytes.toString("base64"),
              mimeType: "image/jpeg",
            });
          } catch {
            continue;
          }
        }
        const lines = [
          mode === "export"
            ? `Exported ${rendered.length} social graphic(s). Share these exact download URLs (expire ${result.expiresAt}):`
            : `Rendered ${rendered.length} preview(s) (${result.platform}). Inspect the images before describing the result.`,
          ...rendered.map(
            (graphic) =>
              `- ${graphic.language} ${graphic.format} ${graphic.width}x${graphic.height}${graphic.derived ? " (derived, not saved)" : ""}: ` +
              (graphic.file
                ? `${graphic.file.path} ${graphic.file.url}`
                : `preview ${graphic.preview.url}`),
          ),
          ...(result.zip
            ? [`ZIP: ${result.zip.fileName} ${result.zip.url}`]
            : []),
          ...(rendered.length > MAX_INLINE_PREVIEWS
            ? [
                `Only the first ${MAX_INLINE_PREVIEWS} previews are inline; open the other preview URLs if needed.`,
              ]
            : []),
        ];
        return {
          content: [
            { type: "text" as const, text: lines.join("\n") },
            ...images,
          ],
          structuredContent: {
            success: true,
            data: result,
            message:
              mode === "export"
                ? "Exported social graphics"
                : "Rendered social graphics previews",
          },
        };
      } catch (error) {
        return fail(error, mode === "export" ? { editor: "graphics", projectId: args.generationId, variantId: args.variantId } : undefined);
      } finally {
        stopHeartbeat();
      }
    },
  );
}
