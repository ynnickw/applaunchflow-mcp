import { loadPickerBundle } from "./picker-bundle.js";
import { readFile } from "node:fs/promises";
import type { McpServer } from "@modelcontextprotocol/server";
import { composePickerHtml, pickerToolMeta } from "./picker-resource.js";
import {
  versionWidgetResourceUri,
  previousWidgetResourceUri,
  widgetResourceMetadata,
  MCP_APP_MIME_TYPE,
} from "./widget-metadata.js";

export const GALLERY_URI = versionWidgetResourceUri(
  "ui://applaunchflow/preview-gallery-v2.html",
);
export const galleryToolMeta = pickerToolMeta(GALLERY_URI);
export const galleryTools = new Set([
  "edit_design",
  "preview_design",
  "preview_screenshot_set",
  "compare_screenshot_designs",
]);
type RecordValue = Record<string, any>;
export function galleryResult(
  name: string,
  result: unknown,
  args: RecordValue = {},
  compact = false,
) {
  if (!galleryTools.has(name) || !result || typeof result !== "object")
    return result;
  const r = result as RecordValue;
  const data = r.structuredContent?.data ?? {};
  const images: string[] = (r.content ?? [])
    .filter(
      (c: RecordValue) => c.type === "image" && c.mimeType === "image/jpeg",
    )
    .map((c: RecordValue) => c.data);
  const legacy = r._meta?.comparisonRows;
  const source: RecordValue[] = data.items ?? legacy ?? [data];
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
    const preview = item.preview ?? r.structuredContent?.preview ?? item;
    const screens =
      Array.isArray(preview.screens) && preview.screens.every(Number.isInteger)
        ? preview.screens
        : args.screens;
    const revision = item.revision ?? args.draft?.revision;
    const state = image
      ? "ready"
      : r.isError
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
            ? "After"
            : "Before"
          : String.fromCharCode(65 + i)
        : name === "compare_screenshot_designs"
          ? "Comparison"
          : args.dryRun
            ? "Dry run"
            : revision
              ? "Private draft"
              : args.layout
                ? "Draft"
                : args.previewId
                  ? "Preview"
                  : "Saved design";
    const note =
      typeof item.preview === "string"
        ? item.preview
        : (item.next ??
          (r.isError
            ? r.content?.find((c: RecordValue) => c.type === "text")?.text
            : undefined));
    return {
      label,
      ...(item.target &&
      item.sessionId &&
      !args.dryRun &&
      (image || state === "pending")
        ? {
            revisionRef: {
              projectId: args.projectId,
              sessionId: item.sessionId,
              revision,
              target: item.target,
            },
          }
        : {}),
      revision,
      screens,
      state,
      image,
      ...(state === "pending"
        ? { projectId: args.projectId, previewId: preview.previewId }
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
    name === "preview_screenshot_set" &&
    projectId &&
    !args.draft &&
    !args.layout &&
    !args.previewId &&
    !r.isError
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
  const target = items[0].target;
  const previewGallery = {
    rows,
    saved: saved ? { ...saved, compact } : undefined,
    language: language ?? target?.language,
    device: device ?? target?.device,
  };
  const manifest = legacy
    ? undefined
    : {
        ...previewGallery,
        rows: rows.map(({ image, ...row }, i) => ({
          ...row,
          ...(image ? { imageIndex: items[i].imageIndex ?? 0 } : {}),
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
    "AppLaunchFlow screenshot previews. Inspect, zoom or compare the rendered designs directly in this card.";
  const legacyUri = versionWidgetResourceUri(
    "ui://applaunchflow/preview-gallery-v1.html",
  );
  for (const [name, uri] of [
    ["preview-gallery", GALLERY_URI],
    ["preview-gallery-previous-uri", previousWidgetResourceUri(GALLERY_URI)!],
    ["preview-gallery-v1", legacyUri],
    ["preview-gallery-v1-previous-uri", previousWidgetResourceUri(legacyUri)!],
  ]) {
    server.registerResource(
      name,
      uri,
      { mimeType: MCP_APP_MIME_TYPE },
      async () => {
        const script = await readFile(
          new URL("./preview-frame.js", import.meta.url),
          "utf8",
        );
        return {
          contents: [
            {
              uri,
              mimeType: MCP_APP_MIME_TYPE,
              text: composePickerHtml(
                origin,
                "Screenshot preview",
                script,
                (await loadPickerBundle("project-list")).style + styles,
              ),
              _meta: widgetResourceMetadata(origin, description),
            },
          ],
        };
      },
    );
  }
}
const styles = `
header,section,nav,footer{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
header:empty,section:empty,nav:empty,footer:empty,small:empty{display:none}
button,select{cursor:pointer}
button:disabled{cursor:default}
select,section button{max-width:100%;min-width:0;font-size:14px;font-weight:500;color:var(--color-slate-600);padding:6px 4px;border-radius:8px}
select:hover,section button:hover{background:var(--color-slate-100)}
:focus-visible{outline:2px solid var(--color-blue-500);outline-offset:-2px}
main{display:grid;grid-template-columns:repeat(var(--cols,1),minmax(0,1fr))}
figure{min-width:0}
.view{overflow:auto;overscroll-behavior:contain;max-height:440px}
.stage{position:relative;margin:auto;border-radius:8px}
.stage img{display:block;width:100%;height:auto;max-width:none}
.top{position:absolute;inset:0;clip-path:inset(0 0 0 var(--cut,50%))}
.divider{position:absolute;top:0;bottom:0;left:var(--cut,50%);width:2px;background:white;box-shadow:0 0 3px #0008}
input[type=range]{display:block;width:100%;height:28px;accent-color:var(--color-blue-600);cursor:ew-resize;margin:6px auto 0}
p{padding:16px;text-align:center;color:var(--color-slate-600);overflow-wrap:anywhere}
@media(max-width:485px){.view{max-height:380px}header,footer{padding:8px 12px}main{padding:12px;gap:8px}select,section button{font-size:12px}}
`;
