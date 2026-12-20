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
  "ui://applaunchflow/preview-gallery-v1.html",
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
  const items: RecordValue[] = data.items ?? legacy ?? [data];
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
  for (const uri of [GALLERY_URI, previousWidgetResourceUri(GALLERY_URI)!]) {
    server.registerResource(
      uri === GALLERY_URI ? "preview-gallery" : "preview-gallery-previous-uri",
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
                styles,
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
:root{color-scheme:light dark;--bg:#fff;--ink:#181a20;--muted:#626670;--line:#e4e6eb;--soft:#f5f6f8;--active:#e5edff;--accent:#1651cc}
@media(prefers-color-scheme:dark){:root{--bg:#1e1f22;--ink:#f5f6f9;--muted:#bec2cb;--line:#383b42;--soft:#141518;--active:#283c5d;--accent:#abccff}}
*{box-sizing:border-box}body{margin:0;color:var(--ink);background:var(--bg);font:14px/1.4 system-ui,sans-serif}
header,nav,footer,figcaption{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
header{padding:12px 14px;border-bottom:1px solid var(--line);justify-content:space-between}
strong{font-size:15px;letter-spacing:-.02em}small,footer{font-size:12px;color:var(--muted)}
button{color:inherit;font:inherit;font-weight:550;font-size:13px;cursor:pointer;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:6px 10px;min-height:34px}
select{color:inherit;background:var(--bg);font:inherit;padding:6px;border:1px solid var(--line);border-radius:8px;max-width:100%}section{padding:8px 12px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}section:empty{display:none}button:hover{background:var(--soft)}button[aria-pressed=true]{background:var(--active);color:var(--accent);border-color:transparent}
button:focus-visible,input:focus-visible,.view:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
main{background:var(--soft);display:grid;gap:12px;padding:12px;grid-template-columns:repeat(var(--cols,1),minmax(0,1fr))}
figure{margin:0;min-width:0}figcaption{justify-content:center;margin:0 0 8px;font-size:13px;font-weight:600}
.view{overflow:auto;border-radius:9px;overscroll-behavior:contain;max-height:440px}
.stage{position:relative;width:100%;margin:auto}
img{display:block;width:100%;height:auto;border-radius:8px}
.top{position:absolute;inset:0;height:100%;clip-path:inset(0 0 0 var(--cut,50%))}
.divider{position:absolute;top:0;bottom:0;left:var(--cut,50%);width:2px;background:white;box-shadow:0 0 3px #0008}
input{width:100%;height:30px;accent-color:var(--accent);cursor:ew-resize;margin:6px 0 0}
footer{padding:10px 14px;justify-content:space-between;border-top:1px solid var(--line)}
p{padding:16px;margin:0;text-align:center;color:var(--muted);overflow-wrap:anywhere}
@media(max-width:485px){header{padding:10px}main{padding:8px;gap:8px}button{padding:5px 8px}.view{max-height:380px}}
`;
