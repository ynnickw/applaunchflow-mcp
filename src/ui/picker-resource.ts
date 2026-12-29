import { ResourceTemplate, type McpServer } from "@modelcontextprotocol/server";
import type { AppLaunchFlowClient } from "../client/api.js";
import {
  externalWidget,
  pinnedWidget,
  rebaseInlineCssAssetUrls,
} from "./widget-assets.js";
import { currentHostedDispatch, upstreamSignal } from "../request-context.js";

import { loadPickerBundle, type PickerName } from "./picker-bundle.js";
import {
  MCP_APP_MIME_TYPE,
  previousWidgetResourceUri,
  widgetResourceMetadata,
} from "./widget-metadata.js";
export { MCP_APP_MIME_TYPE, MCP_WIDGET_DOMAIN } from "./widget-metadata.js";

const ASSET_CACHE_MAX_ENTRIES = 32;
const COMPOSED_HTML_CACHE_MAX_ENTRIES = 32;

const assetCache = new Map<string, Promise<string>>();
const composedHtmlCache = new Map<string, string>();

export function clearPickerResourceCache(): void {
  assetCache.clear();
  composedHtmlCache.clear();
}

function setBoundedCache<T>(
  map: Map<string, T>,
  key: string,
  value: T,
  max: number,
): void {
  if (map.has(key)) map.delete(key);
  while (map.size >= max) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
  map.set(key, value);
}

async function fetchPublicAsset(
  origin: string,
  path: string,
  expectedType: "javascript" | "css",
): Promise<string> {
  const url = new URL(path, `${origin}/`);
  if (url.origin !== origin || !url.pathname.startsWith("/mcp-assets/")) {
    throw new Error("Invalid picker asset URL");
  }
  const cacheKey = `${expectedType}:${url.href}`;
  const existing = assetCache.get(cacheKey);
  if (existing) return existing;
  const pending = (async () => {
    const response = await fetch(url, {
      signal: upstreamSignal(30_000),
      redirect: "error",
    });
    if (
      !response.ok ||
      !(response.headers.get("content-type") || "").includes(expectedType)
    ) {
      throw new Error("Picker bundle asset is unavailable");
    }
    return response.text();
  })();
  setBoundedCache(assetCache, cacheKey, pending, ASSET_CACHE_MAX_ENTRIES);
  void pending.catch(() => {
    if (assetCache.get(cacheKey) === pending) assetCache.delete(cacheKey);
  });
  return pending;
}

async function fetchRemoteManifest(
  origin: string,
  name: string,
  assetFilename: string,
  assetPrefix: string,
): Promise<{ scriptPath: string; stylePath: string | null }> {
  const manifestUrl = `${origin}/mcp-assets/${assetFilename}`;
  const response = await fetch(manifestUrl, {
    signal: upstreamSignal(30_000),
    redirect: "error",
  });
  if (
    !response.ok ||
    !(response.headers.get("content-type") || "").includes("text/html")
  ) {
    throw new Error(
      `${name} assets are unavailable. Build and deploy the dashboard MCP UI assets first.`,
    );
  }
  const html = await response.text();
  if (!html.includes(`/mcp-assets/${assetPrefix}-`)) {
    throw new Error(`Invalid ${name} asset response`);
  }
  const scriptTag = html.match(
    /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*><\/script>/i,
  );
  if (!scriptTag) {
    throw new Error(`Invalid ${name} script asset`);
  }
  const styleTag = html.match(
    /<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["'][^>]*>/i,
  );
  return {
    scriptPath: scriptTag[1],
    stylePath: styleTag ? styleTag[1] : null,
  };
}

export function composePickerHtml(
  origin: string,
  description: string,
  script: string,
  style: string,
): string {
  const escapedOrigin = origin
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;");
  // EXTERNAL(openai-chatgpt): Inline CSS asset URLs must stay anchored to the dashboard origin or oaiusercontent.com rejects relative font loads.
  const safeStyle = rebaseInlineCssAssetUrls(style, origin).replace(
    /<\/style/gi,
    "<\\/style",
  );
  const safeScript = script.replace(/<\/script/gi, "<\\/script");
  // EXTERNAL(openai-chatgpt): ChatGPT strips inline scripts before running the app module in its nested sandbox, so pass embedded-app origin via an inert meta tag.
  const text = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${escapedOrigin}/"><meta name="applaunchflow-mcp-asset-origin" content="${escapedOrigin}">${safeStyle ? `<style>${safeStyle}</style>` : ""}<title>${description}</title></head><body><div id="root"></div><script type="module">${safeScript}</script></body></html>`;
  return text;
}

export function pickerToolMeta(resourceUri: string) {
  return {
    ui: { resourceUri },
    "openai/outputTemplate": resourceUri,
  };
}

export function registerPickerResource(
  server: McpServer,
  client: AppLaunchFlowClient,
  options: {
    name: string;
    uri: string;
    assetFilename?: string;
    assetPrefix?: string;
    bundle?: PickerName;
    description: string;
  },
) {
  const origin = new URL(client.credentials.baseUrl).origin;
  const readResource = async (uri: URL) => {
    const external = currentHostedDispatch()?.claude;
    let paths: { scriptPath: string; stylePath: string | null } | undefined;
    let htmlCacheKey: string;
    let getBundle: () => Promise<{ script: string; style: string }>;
    if (options.bundle) {
      const bundleName = options.bundle;
      const hosted = await pinnedWidget(
        origin,
        options.description,
        bundleName,
      );
      if (hosted) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: MCP_APP_MIME_TYPE,
              text: hosted.text,
              _meta: widgetResourceMetadata(
                origin,
                options.description,
                hosted.assetOrigin,
              ),
            },
          ],
        };
      }
      htmlCacheKey = `pinned:${origin}:${bundleName}:${options.description}`;
      getBundle = () => loadPickerBundle(bundleName);
    } else {
      if (!options.assetFilename || !options.assetPrefix) {
        throw new Error("Missing picker asset descriptor");
      }
      const { scriptPath, stylePath } = await fetchRemoteManifest(
        origin,
        options.name,
        options.assetFilename,
        options.assetPrefix,
      );
      if (external) paths = { scriptPath, stylePath };
      htmlCacheKey = `${external ? "external" : "remote"}:${origin}:${scriptPath}:${stylePath ?? ""}:${options.description}`;
      getBundle = async () => {
        const [script, style] = await Promise.all([
          fetchPublicAsset(origin, scriptPath, "javascript"),
          stylePath
            ? fetchPublicAsset(origin, stylePath, "css")
            : Promise.resolve(""),
        ]);
        return { script, style };
      };
    }

    let text = composedHtmlCache.get(htmlCacheKey);
    if (!text) {
      const { script, style } = await getBundle();
      text = paths
        ? externalWidget(origin, options.description, script, style, paths)
        : composePickerHtml(origin, options.description, script, style);
      setBoundedCache(
        composedHtmlCache,
        htmlCacheKey,
        text,
        COMPOSED_HTML_CACHE_MAX_ENTRIES,
      );
    }
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: MCP_APP_MIME_TYPE,
          text,
          _meta: widgetResourceMetadata(origin, options.description),
        },
      ],
    };
  };
  const previousUri = previousWidgetResourceUri(options.uri);
  const uris = previousUri ? [options.uri, previousUri] : [options.uri];
  for (const [index, uri] of uris.entries()) {
    server.registerResource(
      index === 0 ? options.name : `${options.name}-previous-uri`,
      uri,
      { mimeType: MCP_APP_MIME_TYPE },
      readResource,
    );
  }
  if (previousUri) {
    const bundled = previousUri.match(
      /^(ui:\/\/applaunchflow\/(?:project-list|asset-list)-)[a-f0-9]{64}\.html$/,
    );
    const numbered = previousUri.match(
      /^(ui:\/\/applaunchflow\/(?:screenshot-picker|social-graphics-picker|promo-video-picker|layout-result|intelligence-view)-v)\d+\.html$/,
    );
    const prefix = bundled?.[1] || numbered?.[1];
    if (prefix)
      server.registerResource(
        `${options.name}-compatible-version`,
        new ResourceTemplate(`${prefix}{revision}.html`, { list: undefined }),
        { mimeType: MCP_APP_MIME_TYPE },
        async (uri, { revision }) => {
          const valid =
            typeof revision === "string" &&
            (bundled
              ? /^[a-f0-9]{64}(?:-ui-[a-f0-9]{16})?$/.test(revision)
              : /^\d{1,4}(?:-ui-[a-f0-9]{16})?$/.test(revision));
          if (!valid) throw new Error("Invalid AppLaunchFlow widget version");
          return readResource(uri);
        },
      );
  }
}
