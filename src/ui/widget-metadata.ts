import { createHash } from "node:crypto";

export const MCP_APP_MIME_TYPE = "text/html;profile=mcp-app";
// EXTERNAL(openai-chatgpt): OpenAI requires an explicit sandbox widget domain separate from the authenticated asset origin.
export const MCP_WIDGET_DOMAIN = "https://mcp.applaunchflow.com";

const PUBLIC_STORE_ICON_CDN_DOMAINS = [
  ...Array.from(
    { length: 5 },
    (_, index) => `https://is${index + 1}-ssl.mzstatic.com`,
  ),
  "https://play-lh.googleusercontent.com",
];

export function widgetResourceMetadata(
  origin: string,
  description: string,
  assetOrigin?: string,
) {
  const resourceDomains = [
    origin,
    // EXTERNAL(mcp-apps-chatgpt): Both MCP Apps and ChatGPT CSP require an exact Storage origin with no wildcard.
    "https://ubvbpgodmmitzutgshzu.supabase.co",
    "https://fonts.googleapis.com",
    "https://fonts.gstatic.com",
    ...PUBLIC_STORE_ICON_CDN_DOMAINS,
  ];
  if (["localhost", "127.0.0.1"].includes(new URL(origin).hostname)) {
    resourceDomains.push("http://127.0.0.1:54321");
  }
  return {
    ui: {
      prefersBorder: true,
      csp: {
        resourceDomains: assetOrigin
          ? [...resourceDomains, assetOrigin]
          : resourceDomains,
        connectDomains: resourceDomains,
      },
    },
    "openai/widgetDescription": description,
    "openai/widgetDomain": MCP_WIDGET_DOMAIN,
    "openai/widgetCSP": {
      resource_domains: resourceDomains,
      connect_domains: resourceDomains,
    },
  };
}

export function widgetMetadataFingerprint(
  metadata: unknown = widgetResourceMetadata(
    "https://dashboard.applaunchflow.com",
    "AppLaunchFlow widget resource contract",
  ),
): string {
  return createHash("sha256")
    .update(JSON.stringify({ mimeType: MCP_APP_MIME_TYPE, metadata }))
    .digest("hex")
    .slice(0, 16);
}

const metadataSuffix = `-ui-${widgetMetadataFingerprint()}`;

export function versionWidgetResourceUri(uri: string): string {
  if (!uri.startsWith("ui://applaunchflow/") || !uri.endsWith(".html")) {
    throw new Error("Invalid AppLaunchFlow widget URI");
  }
  return uri.endsWith(`${metadataSuffix}.html`)
    ? uri
    : uri.slice(0, -5) + metadataSuffix + ".html";
}

export function previousWidgetResourceUri(uri: string): string | undefined {
  return uri.endsWith(`${metadataSuffix}.html`)
    ? uri.slice(0, -(metadataSuffix.length + 5)) + ".html"
    : undefined;
}
