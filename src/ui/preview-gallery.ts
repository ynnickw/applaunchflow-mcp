import { gunzipSync } from "node:zlib";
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
  "ui://applaunchflow/preview-gallery-v3.html",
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
  "edit_design",
  "review_screenshot_design",
]);
type RecordValue = Record<string, any>;
export function galleryResult(
  name: string,
  result: unknown,
  args: RecordValue = {},
  compact = false,
) {
  if (
    (name === "edit_design" && args.preview === "none") ||
    (name === "review_screenshot_design" && args.visual === false)
  )
    return result;
  if (!previewResults.has(name) || !result || typeof result !== "object")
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
    const preview =
      item.preview ?? item.visual ?? r.structuredContent?.preview ?? item;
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
    const note =
      typeof item.preview === "string"
        ? item.preview
        : (item.next ??
          (r.isError
            ? r.content?.find((c: RecordValue) => c.type === "text")?.text
            : undefined));
    return {
      label,
      ...(name === "preview_layout" && data.previewUrl
        ? { notice: "Private preview link ready" }
        : {}),
      revision,
      screens,
      state,
      image,
      ...(state === "pending"
        ? {
            projectId: args.projectId,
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
  const target = items.at(-1)?.target;
  const firstVisible = sameSession && !rows.at(-1)?.image ? rows.length - 1 : 0;
  const previewGallery = {
    rows: rows.slice(firstVisible),
    saved: saved ? { ...saved, compact } : undefined,
    language: language ?? target?.language,
    device: device ?? target?.device,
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
                (await dropdownScript()) + "\n" + script,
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
let dropdown: Promise<string> | undefined;
function dropdownScript() {
  return (dropdown ??= readFile(
    new URL("../../picker-release/preview-dropdown.js.gz", import.meta.url),
  ).then((bytes) => gunzipSync(bytes).toString("utf8")));
}
const styles = `
html,body,#root{background:transparent;color-scheme:light dark}
section{width:100%}
figure{margin:0}
.comparison{max-width:560px;margin:auto}
.comparison figcaption{text-align:center}
details{margin:0 8px 6px}
summary{cursor:pointer;width:fit-content;font-size:13px;color:var(--color-slate-600);padding:6px 4px}
@media(prefers-color-scheme:dark){summary{color:#cbd5e1}}
figcaption{font-size:13px;font-weight:600;margin-bottom:5px}
@media(prefers-color-scheme:dark){figcaption,header strong,p{color:#cbd5e1}}
header,section{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
small:empty{display:none}
button{cursor:pointer}
button:disabled{cursor:default}
:focus-visible{outline:2px solid var(--color-blue-500);outline-offset:-2px}
main{display:grid;grid-template-columns:minmax(0,1fr)}
figure{min-width:0}
.stage{max-width:calc(var(--ratio) * 360px);display:flex;margin:auto}
.stage>div{flex:1 1 0;min-width:0;overflow:hidden}
.stage img{display:block;width:100%;height:auto;max-width:none}
p{padding:16px;text-align:center;color:var(--color-slate-600);overflow-wrap:anywhere}
@media(max-width:485px){.stage{max-width:calc(var(--ratio) * 310px)}header{padding:8px 12px}main{padding:8px 12px;gap:8px}section button{font-size:12px;padding-inline:8px;gap:4px}}
`;
