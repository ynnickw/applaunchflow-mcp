import { widgetErrorMessage } from "../contracts/mcpWidgetError.js";
import { galleryBundle } from "./gallery-bundle.js";
import { pinnedWidget } from "./widget-assets.js";
import type { McpServer } from "@modelcontextprotocol/server";
import { composePickerHtml, pickerToolMeta } from "./picker-resource.js";
import {
  versionWidgetResourceUri,
  previousWidgetResourceUri,
  widgetResourceMetadata,
  MCP_APP_MIME_TYPE,
} from "./widget-metadata.js";

export const GALLERY_URI = versionWidgetResourceUri(
  "ui://applaunchflow/preview-gallery-v5.html",
);
export const galleryToolMeta = pickerToolMeta(GALLERY_URI);
export const galleryTools = new Set([
  "preview_design",
  "preview_screenshot_set",
  "preview_layout",
  "compare_screenshot_designs",
]);
const previewResults = new Set([
  ...galleryTools,
  "get_screenshot_preview",
  "edit_design",
  "review_screenshot_design",
]);
type RecordValue = Record<string, any>;
export function galleryResult(
  name: string,
  result: unknown,
  args: RecordValue = {},
) {
  if (
    (name === "edit_design" && args.preview === "none") ||
    (name === "review_screenshot_design" && args.visual === false)
  )
    return result;
  if (!previewResults.has(name) || !result || typeof result !== "object")
    return result;
  const r = result as RecordValue;
  const failure = widgetErrorMessage(
    r,
    name === "edit_design" ? "write" : "read",
  );
  const data = r.structuredContent?.data ?? {};
  const failed = r.isError || r.structuredContent?.success === false;
  const images: string[] = (failed ? [] : (r.content ?? []))
    .filter(
      (c: RecordValue) => c.type === "image" && c.mimeType === "image/jpeg",
    )
    .map((c: RecordValue) => c.data);
  const legacy = r._meta?.comparisonRows;
  const source: RecordValue[] = failed
    ? [{}]
    : (data.items ?? legacy ?? [data]);
  const sameSession =
    source.length > 1 &&
    source.every(
      (item) =>
        item.sessionId &&
        item.sessionId === source[0].sessionId &&
        Number.isInteger(item.revision),
    );
  const items = sameSession
    ? [...source].sort((a, b) => a.revision - b.revision)
    : source;
  const rows = items.map((item, i) => {
    const index = items.length === 1 ? 0 : item.imageIndex;
    const image =
      item.image ?? (Number.isInteger(index) ? images[index] : undefined);
    const preview =
      item.preview ?? item.visual ?? r.structuredContent?.preview ?? item;
    const screens =
      Array.isArray(preview.screens) && preview.screens.every(Number.isInteger)
        ? preview.screens
        : args.screens;
    const revision = item.revision ?? args.draft?.revision;
    const state = image
      ? "ready"
      : failed
        ? "failed"
        : typeof item.preview === "string"
          ? "unavailable"
          : (preview.status ?? "no-preview");
    const label =
      items.length > 1
        ? items.length === 2 &&
          items[0].sessionId &&
          items[0].sessionId === items[1].sessionId &&
          items[0].revision < items[1].revision
          ? i
            ? "Latest draft"
            : "Before"
          : String.fromCharCode(65 + i)
        : name === "compare_screenshot_designs"
          ? "Comparison"
          : args.dryRun
            ? "Dry run"
            : (item.forkedFrom ?? data.forkedFrom)
              ? "Branch from revision " + (item.forkedFrom ?? data.forkedFrom)
              : revision
                ? "Private draft"
                : args.layout
                  ? "Draft"
                  : args.previewId
                    ? "Preview"
                    : "Saved design";
    const note = failure
      ? undefined
      : typeof item.preview === "string"
        ? item.preview
        : (item.next ??
          (r.isError
            ? r.content?.find((c: RecordValue) => c.type === "text")?.text
            : undefined));
    return {
      label,
      ...(failure
        ? { notice: failure }
        : name === "preview_layout" && data.previewUrl
          ? { notice: "Private preview link ready" }
          : {}),
      revision,
      screens,
      state,
      image,
      ...(state === "pending"
        ? {
            projectId: item.projectId ?? data.projectId ?? args.projectId,
            previewId: preview.previewId ?? item.previewId,
          }
        : {}),
      note: typeof note === "string" ? note.slice(0, 280) : undefined,
    };
  });
  const { comparisonRows, ...meta } = r._meta ?? {};
  const {
    projectId,
    variantId,
    device,
    language,
    platform,
    displaySize,
    screens,
  } = args;
  const saved =
    (name === "preview_screenshot_set" || name === "preview_layout") &&
    projectId &&
    !args.draft &&
    !args.layout &&
    !args.previewId &&
    !failed
      ? {
          projectId,
          variantId,
          device,
          language,
          platform,
          displaySize,
          screens,
        }
      : undefined;
  const firstVisible = sameSession && !rows.at(-1)?.image ? rows.length - 1 : 0;
  const previewGallery = {
    rows: rows.slice(firstVisible),
    saved: saved ?? undefined,
  };
  const manifest = legacy
    ? undefined
    : {
        ...previewGallery,
        rows: previewGallery.rows.map(({ image, ...row }, i) => ({
          ...row,
          ...(image
            ? {
                imageIndex:
                  items.length === 1 ? 0 : items[firstVisible + i].imageIndex,
              }
            : {}),
        })),
      };
  return {
    ...r,
    ...(manifest && r.structuredContent
      ? {
          structuredContent: {
            ...r.structuredContent,
            previewManifest: manifest,
          },
        }
      : {}),
    _meta: { ...meta, previewGallery },
  };
}

export function registerGallery(server: McpServer, baseUrl: string) {
  const origin = new URL(baseUrl).origin;
  const description =
    "AppLaunchFlow screenshot previews. Shows the requested design or labeled comparison images.";
  const legacyUri = versionWidgetResourceUri(
    "ui://applaunchflow/preview-gallery-v1.html",
  );
  for (const [name, uri] of [
    ["preview-gallery", GALLERY_URI],
    ["preview-gallery-previous-uri", previousWidgetResourceUri(GALLERY_URI)!],
    ["preview-gallery-v4", versionWidgetResourceUri("ui://applaunchflow/preview-gallery-v4.html")],
    ["preview-gallery-v4-previous-uri", "ui://applaunchflow/preview-gallery-v4.html"],
    [
      "preview-gallery-v3",
      versionWidgetResourceUri("ui://applaunchflow/preview-gallery-v3.html"),
    ],
    [
      "preview-gallery-v3-previous-uri",
      "ui://applaunchflow/preview-gallery-v3.html",
    ],
    [
      "preview-gallery-v2",
      versionWidgetResourceUri("ui://applaunchflow/preview-gallery-v2.html"),
    ],
    [
      "preview-gallery-v2-previous-uri",
      "ui://applaunchflow/preview-gallery-v2.html",
    ],
    ["preview-gallery-v1", legacyUri],
    ["preview-gallery-v1-previous-uri", previousWidgetResourceUri(legacyUri)!],
  ]) {
    server.registerResource(
      name,
      uri,
      { mimeType: MCP_APP_MIME_TYPE },
      async () => {
        const title = "Screenshot preview";
        const hosted = await pinnedWidget(origin, title, "preview-gallery");
        let text = hosted?.text;
        if (!text) {
          const { script, style } = await galleryBundle();
          text = composePickerHtml(origin, title, script, style);
        }
        return {
          contents: [
            {
              uri,
              mimeType: MCP_APP_MIME_TYPE,
              text,
              _meta: widgetResourceMetadata(
                origin,
                description,
                hosted?.assetOrigin,
              ),
            },
          ],
        };
      },
    );
  }
}
