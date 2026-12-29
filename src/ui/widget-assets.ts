import { createHash } from "node:crypto";
import type { ServerResponse } from "node:http";
import { currentHostedDispatch } from "../request-context.js";
import { galleryBundle } from "./gallery-bundle.js";
import { loadPickerBundle, type PickerName } from "./picker-bundle.js";

export function rebaseInlineCssAssetUrls(css: string, origin: string): string {
  return css.replace(
    /url\(\s*(["']?)(\.\.?\/[^"'()]+)\1\s*\)/g,
    (_match, quote: string, relativePath: string) => {
      const absoluteUrl = new URL(relativePath, `${origin}/mcp-assets/`).href;
      return `url(${quote}${absoluteUrl}${quote})`;
    },
  );
}

type Widget = PickerName | "preview-gallery";
type Paths = { scriptPath: string; stylePath: string | null };

function asset(path: string, data: string, origin: string) {
  const url = new URL(path, origin);
  if (
    url.origin !== origin ||
    !/^\/(?:mcp-assets|widget-assets)\/[\w.-]+\.(?:js|css)$/.test(
      url.pathname,
    ) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error("Invalid widget URL");
  const digest = createHash("sha384").update(data).digest("base64");
  return `"${url.href}" crossorigin="anonymous" integrity="sha384-${digest}"`;
}

export function externalWidget(
  origin: string,
  title: string,
  script: string,
  style: string,
  paths: Paths,
  host = origin,
) {
  const css = paths.stylePath
    ? `<link rel="stylesheet" href=${asset(paths.stylePath, style, host)}>`
    : "";
  const js = asset(paths.scriptPath, script, host);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${origin}/"><meta name="applaunchflow-mcp-asset-origin" content="${origin}">${css}<title>${title}</title></head><body><div id="root"></div><script type="module" src=${js}></script></body></html>`;
}

async function buildAssets(origin: string) {
  const files = new Map<string, string>();
  function add(data: string, ext: string) {
    const digest = createHash("sha256").update(data).digest("hex");
    const path = `/widget-assets/${digest}.${ext}`;
    files.set(path, data);
    return path;
  }
  const widgets = new Map<Widget, Paths>();
  for (const name of [
    "project-list",
    "asset-list",
    "preview-gallery",
  ] as const) {
    const bundle =
      name === "preview-gallery"
        ? await galleryBundle()
        : await loadPickerBundle(name);
    widgets.set(name, {
      scriptPath: add(bundle.script, "js"),
      stylePath: add(rebaseInlineCssAssetUrls(bundle.style, origin), "css"),
    });
  }
  return { files, widgets };
}

let cached:
  | { origin: string; pending: ReturnType<typeof buildAssets> }
  | undefined;
function assets(origin: string) {
  if (cached?.origin === origin) return cached.pending;
  const pending = buildAssets(origin);
  cached = { origin, pending };
  void pending.catch(() => {
    if (cached?.pending === pending) cached = undefined;
  });
  return pending;
}

export async function pinnedWidget(
  origin: string,
  title: string,
  name: Widget,
) {
  const dispatch = currentHostedDispatch();
  if (!dispatch?.claude || !dispatch.widgetOrigin) return;
  const { files, widgets } = await assets(origin);
  const paths = widgets.get(name)!;
  const assetOrigin = dispatch.widgetOrigin;
  return {
    assetOrigin,
    text: externalWidget(
      origin,
      title,
      files.get(paths.scriptPath)!,
      files.get(paths.stylePath!)!,
      paths,
      assetOrigin,
    ),
  };
}

export async function serveWidgetAsset(
  path: string,
  origin: string,
  response: ServerResponse,
) {
  if (!/^\/widget-assets\/[a-f0-9]{64}\.(js|css)$/.test(path)) return false;
  const data = (await assets(origin)).files.get(path);
  if (!data) return false;
  response.writeHead(200, {
    "content-type": path.endsWith(".js")
      ? "text/javascript; charset=utf-8"
      : "text/css; charset=utf-8",
    "access-control-allow-origin": "*",
    "cache-control": "public, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
  });
  response.end(data);
  return true;
}
