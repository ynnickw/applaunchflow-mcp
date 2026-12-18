import type { McpServer } from "@modelcontextprotocol/server";
import type { AppLaunchFlowClient } from "../client/api.js";
import { listPublicTemplateIds } from "../catalog.js";
import { buildTemplateGalleryUrl } from "../template-previews.js";
import { registerPickerResource } from "./picker-resource.js";
import { versionWidgetResourceUri } from "./widget-metadata.js";
import { packCatalogPayload } from "./catalog-payload.js";

export const SCREENSHOT_PICKER_URI = versionWidgetResourceUri(
  "ui://applaunchflow/screenshot-picker-v21.html",
);

async function assertProjectAccess(
  client: AppLaunchFlowClient,
  generationId: string,
): Promise<void> {
  await client.getProject(generationId);
}

export async function createScreenshotPickerResult(
  client: AppLaunchFlowClient,
  {
    generationId,
    catalogKey,
    deviceType,
    templateIds: requestedIds,
    selectedTemplateId,
    title,
  }: {
    generationId: string;
    catalogKey: string;
    deviceType: "phone" | "tablet" | "desktop";
    templateIds?: string[];
    selectedTemplateId?: string;
    title?: string;
  },
) {
  await assertProjectAccess(client, generationId);
  const catalog = await client.requestJson<{
    templateIds: string[];
    paletteOptions?: unknown;
    templateLayoutsByDevice: Record<string, Record<string, unknown>>;
  }>("/api/screenshots/template-catalog", {
    query: { generationId, catalogKey },
  });
  const templateIds = listPublicTemplateIds(
    catalog.templateLayoutsByDevice?.[deviceType] || {},
    requestedIds,
  );
  if (!templateIds.length)
    throw new Error(
      "No personalized layouts available. Prepare screenshot styles again.",
    );
  const galleryUrl = buildTemplateGalleryUrl(client.credentials.baseUrl, {
    generationId,
    catalogKey,
    deviceType,
    templateIds,
    selectedTemplateId: templateIds.includes(selectedTemplateId || "")
      ? selectedTemplateId
      : undefined,
    title,
    applySelection: true,
  });
  return {
    content: [
      {
        type: "text" as const,
        text: `Choose a style in the inline picker. If it is not displayed, open: ${galleryUrl}`,
      },
    ],
    structuredContent: {
      success: true,
      data: { generationId, catalogKey, deviceType, templateIds, galleryUrl },
      message: "Screenshot picker ready",
    },
    _meta: {
      picker: packCatalogPayload({
        generationId,
        catalogKey,
        deviceType,
        templateIds,
        selectedTemplateId,
        galleryUrl,
        paletteOptions: catalog.paletteOptions,
        templateLayoutsByDevice: catalog.templateLayoutsByDevice,
      }),
    },
  };
}

export function registerScreenshotPicker(
  server: McpServer,
  client: AppLaunchFlowClient,
) {
  registerPickerResource(server, client, {
    name: "screenshot-picker",
    uri: SCREENSHOT_PICKER_URI,
    assetFilename: "screenshot-picker.html",
    assetPrefix: "screenshot-picker",
    description:
      "Choose a personalized screenshot template and V1/V2 palette, then create a new variant.",
  });
}
