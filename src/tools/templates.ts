import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import {
  buildTemplateGalleryUrl,
  TEMPLATE_PREVIEW_DEVICE_TYPES,
} from "../template-previews.js";
import { fail, resolveRequestedTemplateIds } from "./utils.js";
import {
  createScreenshotPickerResult,
  SCREENSHOT_PICKER_URI,
} from "../ui/screenshot-picker.js";
import { pickerToolMeta } from "../ui/picker-resource.js";

export function registerTemplateTools(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  server.registerTool(
    "browse_templates",
    {
      title: "Browse & Select Template",
      description:
        "Displays the cached screenshot-style picker and returns its gallery URL for a device and optional template subset. A project plus prepared catalogKey enables personalized V1/V2 previews; without a catalog it provides static discovery. This read never generates options, applies a style or creates a variant.",
      inputSchema: z.object({
        deviceType: z
          .enum(TEMPLATE_PREVIEW_DEVICE_TYPES)
          .optional()
          .describe("Which preview device the gallery should show first."),
        templateIds: z
          .array(z.string())
          .optional()
          .describe("Optional subset of template ids to show in the gallery."),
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
            "Project UUID from prepare_screenshot_styles. Pass together with catalogKey to show the real personalized previews.",
          ),
        catalogKey: z
          .string()
          .min(1)
          .max(128)
          .optional()
          .describe(
            "Catalog key from prepare_screenshot_styles. Pass together with generationId.",
          ),
      }),
      _meta: pickerToolMeta(SCREENSHOT_PICKER_URI),
    },
    async ({
      deviceType = "phone",
      templateIds,
      selectedTemplateId,
      title,
      generationId,
      catalogKey,
    }) => {
      try {
        if (Boolean(generationId) !== Boolean(catalogKey)) {
          return fail(
            new Error(
              "generationId and catalogKey must be passed together to open personalized previews.",
            ),
          );
        }
        const payload = await client.listTemplates();
        const availableIds = new Set(
          payload.templates.map((template) => template.id),
        );
        const resolved = resolveRequestedTemplateIds({
          requestedIds: templateIds,
          availableIds,
          toolName: "browse_templates",
          templateKind: "template ids",
          registryKind: "template registry",
          prepareToolName: "prepare_screenshot_styles",
        });
        if (!resolved.ok) {
          return fail(resolved.error);
        }
        const { filteredTemplateIds } = resolved;

        const pickerResult =
          generationId && catalogKey
            ? await createScreenshotPickerResult(client, {
                generationId,
                catalogKey,
                deviceType,
                templateIds: filteredTemplateIds,
                selectedTemplateId,
                title,
              })
            : undefined;
        const galleryUrl =
          pickerResult?.galleryUrl ??
          buildTemplateGalleryUrl(client.credentials.baseUrl, {
            deviceType,
            templateIds: filteredTemplateIds.length
              ? filteredTemplateIds
              : undefined,
            selectedTemplateId:
              selectedTemplateId && availableIds.has(selectedTemplateId)
                ? selectedTemplateId
                : undefined,
            title,
          });
        const shown = pickerResult?.templateIds ?? filteredTemplateIds;
        const choices = payload.templates
          .filter((t) => shown.includes(t.id))
          .map((t, index) => ({
            position: index + 1,
            templateId: t.id,
            description: t.description,
            categories: t.categories,
            font: t.typography?.fontFamily,
          }));
        const personalized = Boolean(pickerResult);
        const guidance = personalized
          ? "Show the picker or share the exact gallery URL. Confirmation creates the variant once. If asked to choose, use the ordered choices to match the app and preview the cached style with preview_screenshot_set using projectId, device and style {catalogKey, templateId, paletteMode}. Apply that same choice only when authorized. Keep internal IDs private."
          : "Static discovery mode copies the chosen template id.";
        return {
          _meta: pickerResult?._meta || {
            picker: { mode: "discovery", galleryUrl },
          },
          content: [
            {
              type: "text" as const,
              text: [
                pickerResult
                  ? "Choose a screenshot style in the picker."
                  : "Browse screenshot styles in the gallery.",
                `Template gallery URL: ${galleryUrl}`,
                guidance,
                ...(personalized
                  ? [
                      JSON.stringify({
                        generationId,
                        catalogKey,
                        deviceType,
                        choices,
                      }),
                    ]
                  : []),
              ].join("\n"),
            },
          ],
          structuredContent: {
            success: true,
            data: {
              galleryUrl,
              userFacingUrl: galleryUrl,
              deviceType,
              templateIds: shown,
              ...(personalized
                ? {
                    generationId,
                    catalogKey,
                    choices,
                    palettes: ["v1", "v2"],
                    guidance,
                  }
                : {}),
              browserOpened: false,
              personalized,
            },
            message: "Prepared template gallery",
          },
        };
      } catch (error) {
        return fail(error);
      }
    },
  );
}
