#!/usr/bin/env node

import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { serveWidgetAsset } from "./ui/widget-assets.js";
import { createHash, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import {
  createMcpHandler,
  parseJSONRPCMessage,
  SUPPORTED_PROTOCOL_VERSIONS,
  type AuthInfo,
  type McpHttpHandler,
} from "@modelcontextprotocol/server";
import { toWebRequest } from "@modelcontextprotocol/node";
import { createCatalogRefresh, normalizePreviewCall } from "./catalog-refresh.js";
import { createAppLaunchFlowServer } from "./index.js";
import {
  currentHostedDispatch,
  runWithHostedDispatch,
  runWithRequestTelemetry,
  upstreamSignal,
  withWidgetFallback,
} from "./request-context.js";
import {
  abortedRequestCompletion,
  errorCategory,
  protocolErrorCategory,
  safeRpcMethod,
} from "./telemetry.js";

import { mcpClientName, requireMcpAnalyticsConfig } from "./mcp-analytics.js";

const DEFAULT_PORT = 8787;
export const MAX_MCP_BODY_BYTES = 36 * 1024 * 1024;
const INTROSPECTION_TIMEOUT_MS = 10_000;
const INTROSPECTION_CACHE_TTL_MS = 60_000;
const INTROSPECTION_CACHE_MAX_ENTRIES = 512;
const HTTP_KEEP_ALIVE_TIMEOUT_MS = 65_000;
const HTTP_HEADERS_TIMEOUT_MS = 70_000;
const DEFAULT_DASHBOARD_URL = "https://dashboard.applaunchflow.com";
const SERVICE_VERSION = (
  createRequire(import.meta.url)("../package.json") as { version: string }
).version;

const introspectionCache = new Map<
  string,
  { auth: AuthInfo; expiresAtMs: number }
>();

export function clearIntrospectionCache(): void {
  introspectionCache.clear();
}

function introspectionCacheKey(
  dashboardUrl: string,
  expectedResource: string,
  token: string,
): string {
  return createHash("sha256")
    .update(dashboardUrl)
    .update("\0")
    .update(expectedResource)
    .update("\0")
    .update(token)
    .digest("hex");
}

function sourceCommitSha(): string | null {
  const value = process.env.RAILWAY_GIT_COMMIT_SHA?.trim();
  return value && /^[a-f\d]{40,64}$/i.test(value) ? value.toLowerCase() : null;
}
const REQUIRED_SCOPES = [
  "projects:read",
  "projects:write",
  "assets:write",
  "generations:write",
] as const;
const OPTIONAL_SCOPES = ["stores:read", "stores:write"];
const SCOPE_CACHE_MS = 10 * 60_000;
let optionalScopes: { base: string; expires: number; scopes: string[] } | null =
  null;

async function supportedScopes(): Promise<string[]> {
  const base = dashboardBaseUrl();
  if (optionalScopes?.base !== base || optionalScopes.expires < Date.now()) {
    const known = await fetch(
      `${base}/.well-known/oauth-authorization-server`,
      { signal: AbortSignal.timeout(3_000) },
    )
      .then(async (response) =>
        response.ok
          ? ((await response.json()) as { scopes_supported?: unknown })
              .scopes_supported
          : null,
      )
      .catch(() => null);
    if (!Array.isArray(known))
      return [
        ...REQUIRED_SCOPES,
        ...(optionalScopes?.base === base
          ? optionalScopes.scopes
          : ["stores:read", "stores:write"]),
      ];
    optionalScopes = {
      base,
      expires: Date.now() + SCOPE_CACHE_MS,
      scopes: OPTIONAL_SCOPES.filter((scope) => known.includes(scope)),
    };
  }
  return [...REQUIRED_SCOPES, ...optionalScopes.scopes];
}
const SUPPORTED_HTTP_PROTOCOL_VERSIONS = new Set([
  ...SUPPORTED_PROTOCOL_VERSIONS,
  "2026-07-28",
]);

type IntrospectionPayload = {
  active: boolean;
  clientId?: string;
  scopes?: string[];
  expiresAt?: number;
  userId?: string;
  resource?: string;
};

function normalizeBaseUrl(value: string): string {
  return value.replace(/\/+$/, "");
}

function dashboardBaseUrl(): string {
  return normalizeBaseUrl(
    process.env.APPLAUNCHFLOW_BASE_URL || DEFAULT_DASHBOARD_URL,
  );
}

function publicBaseUrl(request?: IncomingMessage): string {
  const configured = process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL;
  if (configured) {
    const parsed = new URL(configured);
    if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
      throw new Error(
        "APPLAUNCHFLOW_MCP_PUBLIC_URL must use HTTPS in production",
      );
    }
    parsed.pathname = parsed.pathname.replace(/\/mcp\/?$/, "");
    parsed.search = "";
    parsed.hash = "";
    return normalizeBaseUrl(parsed.toString());
  }

  const host = request?.headers.host || `127.0.0.1:${DEFAULT_PORT}`;
  const protocol = process.env.NODE_ENV === "production" ? "https" : "http";
  return `${protocol}://${host}`;
}

function resourceIdentifier(request?: IncomingMessage): string {
  return `${publicBaseUrl(request)}/mcp`;
}

function resourceMetadataUrl(request?: IncomingMessage): string {
  return `${publicBaseUrl(request)}/.well-known/oauth-protected-resource`;
}

function json(
  response: ServerResponse,
  status: number,
  payload: unknown,
  headers: Record<string, string> = {},
): void {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...headers,
  });
  response.end(JSON.stringify(payload));
}

function bearerToken(request: IncomingMessage): string | null {
  const header = request.headers.authorization;
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1]?.trim() || null;
}

function unauthorized(
  request: IncomingMessage,
  response: ServerResponse,
): void {
  json(
    response,
    401,
    {
      jsonrpc: "2.0",
      error: { code: -32001, message: "Authorization required" },
      id: null,
    },
    {
      "www-authenticate": `Bearer resource_metadata="${resourceMetadataUrl(request)}"`,
    },
  );
}

function methodNotAllowed(response: ServerResponse): void {
  json(
    response,
    405,
    {
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed" },
      id: null,
    },
    { allow: "POST" },
  );
}

async function introspectToken(
  request: IncomingMessage,
  token: string,
  onStatus: (status: number) => void,
): Promise<AuthInfo | null> {
  const dashboardUrl = dashboardBaseUrl();
  const expectedResource = resourceIdentifier(request);
  const cacheKey = introspectionCacheKey(dashboardUrl, expectedResource, token);
  const now = Date.now();
  const cached = introspectionCache.get(cacheKey);
  if (cached) {
    if (cached.expiresAtMs > now) {
      introspectionCache.delete(cacheKey);
      introspectionCache.set(cacheKey, cached);
      return cached.auth;
    }
    introspectionCache.delete(cacheKey);
  }

  const response = await fetch(
    `${dashboardUrl}/api/auth/mcp/introspect`,
    {
      signal: upstreamSignal(INTROSPECTION_TIMEOUT_MS),
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
      },
    },
  );

  onStatus(response.status);
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) return null;
    throw new Error("Authorization service unavailable");
  }
  const payload = (await response.json()) as IntrospectionPayload;
  if (payload?.active === false) return null;
  if (
    payload?.active !== true ||
    typeof payload.userId !== "string" ||
    !Array.isArray(payload.scopes) ||
    !payload.scopes.every((scope) => typeof scope === "string") ||
    (payload.clientId !== undefined && typeof payload.clientId !== "string") ||
    (payload.resource !== undefined && typeof payload.resource !== "string") ||
    (payload.expiresAt !== undefined && !Number.isFinite(payload.expiresAt))
  ) {
    throw new Error("Invalid introspection response");
  }
  if (
    !payload.active ||
    !payload.userId ||
    (REQUIRED_SCOPES.some((scope) => !payload.scopes?.includes(scope)) &&
    !(payload.scopes.includes("projects:read") && payload.scopes.every(s=>["projects:read","openid","email"].includes(s))))
  ) {
    return null;
  }

  if (payload.resource && payload.resource !== expectedResource) return null;

  const auth: AuthInfo = {
    token,
    clientId: payload.clientId || "applaunchflow-mcp",
    scopes: payload.scopes || [],
    expiresAt: payload.expiresAt,
    resource: new URL(expectedResource),
    extra: { userId: payload.userId },
  };
  const tokenExpiryMs =
    payload.expiresAt !== undefined
      ? payload.expiresAt * 1000
      : now + INTROSPECTION_CACHE_TTL_MS;
  const expiresAtMs = Math.min(now + INTROSPECTION_CACHE_TTL_MS, tokenExpiryMs);
  if (expiresAtMs - now > 1000) {
    while (introspectionCache.size >= INTROSPECTION_CACHE_MAX_ENTRIES) {
      const oldest = introspectionCache.keys().next().value;
      if (!oldest) break;
      introspectionCache.delete(oldest);
    }
    introspectionCache.set(cacheKey, { auth, expiresAtMs });
  }
  return auth;
}

async function writeWebResponse(
  webResponse: Response,
  response: ServerResponse,
  abortSignal: AbortSignal,
): Promise<void> {
  const headers: Record<string, string> = {};
  for (const [name, value] of webResponse.headers) {
    headers[name] = value;
  }
  response.writeHead(webResponse.status, headers);
  if (!webResponse.body) {
    response.end();
    return;
  }
  let drainResolve: (() => void) | undefined;
  const onDrain = () => {
    drainResolve?.();
    drainResolve = undefined;
  };
  response.on("drain", onDrain);
  const aborted = new Promise<void>((resolve) => {
    if (abortSignal.aborted) resolve();
    else abortSignal.addEventListener("abort", () => resolve(), { once: true });
  });
  try {
    for await (const chunk of webResponse.body) {
      if (abortSignal.aborted) break;
      if (response.write(chunk) === false) {
        await Promise.race([
          new Promise<void>((resolve) => {
            drainResolve = resolve;
          }),
          aborted,
        ]);
      }
    }
  } catch {
  } finally {
    response.off("drain", onDrain);
  }
  if (!response.writableEnded) response.end();
}

async function handleMcp(
  request: IncomingMessage,
  response: ServerResponse,
  refreshCatalog: ReturnType<typeof createCatalogRefresh>,
  mcpHandler: McpHttpHandler,
) {
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("X-AppLaunchFlow-MCP-Version", SERVICE_VERSION);
  const startedAt = Date.now();
  const requestId =
    (typeof request.headers["x-request-id"] === "string" &&
      request.headers["x-request-id"].slice(0, 128)) ||
    randomUUID();
  let authStatus: "missing" | "pending" | "invalid" | "valid" | "unavailable" =
    "missing";
  const diagnostics: {
    authUpstreamStatus?: number;
    authDurationMs?: number;
    protocolVersion?: string;
    rpcMethod?: string;
    errorCategory?: string;
  } = {};
  const protocolVersion = request.headers["mcp-protocol-version"];
  if (protocolVersion !== undefined) {
    diagnostics.protocolVersion =
      typeof protocolVersion === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(protocolVersion)
        ? protocolVersion
        : "invalid";
    if (
      diagnostics.protocolVersion !== "invalid" &&
      !SUPPORTED_HTTP_PROTOCOL_VERSIONS.has(diagnostics.protocolVersion)
    ) {
      diagnostics.errorCategory = "unsupported_protocol_version";
    }
  }
  response.setHeader("x-request-id", requestId);
  let logged = false;
  const logRequest = (aborted = false) => {
    if (logged) return;
    logged = true;
    const durationMs = Date.now() - startedAt;
    console.info(
      JSON.stringify({
        event: "mcp_http_request",
        requestId,
        method: request.method || "UNKNOWN",
        path: request.url?.split("?", 1)[0] || "/mcp",
        status: aborted ? 499 : response.statusCode,
        auth: authStatus,
        durationMs,
        userAgent: request.headers["user-agent"]?.slice(0, 256) || null,
        ...diagnostics,
        ...(aborted
          ? {
              completion: abortedRequestCompletion(
                diagnostics.rpcMethod,
                durationMs,
                response.headersSent,
              ),
            }
          : {}),
      }),
    );
  };
  response.once("finish", () => logRequest());
  response.once("close", () => logRequest(!response.writableFinished));

  const token = bearerToken(request);
  if (!token) {
    unauthorized(request, response);
    return;
  }
  authStatus = "pending";

  let auth: AuthInfo | null = null;
  const authStartedAt = Date.now();
  try {
    auth = await introspectToken(request, token, (status) => {
      diagnostics.authUpstreamStatus = status;
    });
  } catch (error) {
    authStatus = "unavailable";
    diagnostics.errorCategory = "authorization_service_unavailable";
    console.error(
      JSON.stringify({
        event: "mcp_auth_error",
        requestId,
        errorCategory: errorCategory(error),
        ...(diagnostics.authUpstreamStatus !== undefined
          ? { upstreamStatus: diagnostics.authUpstreamStatus }
          : {}),
      }),
    );
    json(
      response,
      503,
      {
        jsonrpc: "2.0",
        error: { code: -32002, message: "Authorization service unavailable" },
        id: null,
      },
      { "retry-after": "5" },
    );
    return;
  } finally {
    diagnostics.authDurationMs = Date.now() - authStartedAt;
  }

  if (!auth) {
    authStatus = "invalid";
    unauthorized(request, response);
    return;
  }
  authStatus = "valid";

  if (request.method !== "POST") {
    methodNotAllowed(response);
    return;
  }

  let notifyCatalogChange = false;
  const abortController = new AbortController();
  const onClose = () => {
    if (!response.writableFinished) abortController.abort();
  };
  response.once("close", onClose);

  await runWithRequestTelemetry(requestId, async () => {
    try {
      const webRequest = await toWebRequest(request, undefined, {
        maxRequestBodySize: MAX_MCP_BODY_BYTES,
      });
      const rawBody = await webRequest.text();
      let parsedBody: unknown;
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        diagnostics.errorCategory = "invalid_json";
        json(response, 400, {
          jsonrpc: "2.0",
          error: { code: -32700, message: "Parse error: Invalid JSON" },
          id: null,
        });
        return;
      }
      let bodyChanged = false;
      const forwardHeaders = new Headers(webRequest.headers);
      try {
        const message = parseJSONRPCMessage(parsedBody);
        if ("method" in message && "id" in message) {
          const nameHeader = forwardHeaders.get("mcp-name");
          const normalized =
            nameHeader === null || nameHeader === message.params?.name
              ? normalizePreviewCall(parsedBody)
              : parsedBody;
          if (normalized !== parsedBody) {
            bodyChanged = true;
            if (nameHeader === "preview_screenshots") {
              forwardHeaders.set("mcp-name", "preview_layout");
            }
          }
          if (typeof protocolVersion !== "string" || protocolVersion < "2026-07-28") {
            notifyCatalogChange = refreshCatalog(
              token,
              message.method,
              bodyChanged || message.params?.name === "screenshot_draft",
            );
          }
          parsedBody = normalized;
        }
      } catch {
        diagnostics.errorCategory = "invalid_jsonrpc";
      }
      if (parsedBody && typeof parsedBody === "object") {
        const method = safeRpcMethod(
          "method" in parsedBody
            ? (parsedBody as { method?: unknown }).method
            : undefined,
        );
        if (method) diagnostics.rpcMethod = method;
      }
      const forwardBody = bodyChanged ? JSON.stringify(parsedBody) : rawBody;
      forwardHeaders.delete("content-encoding");
      forwardHeaders.delete("transfer-encoding");
      forwardHeaders.set(
        "content-length",
        String(Buffer.byteLength(forwardBody, "utf8")),
      );
      const forwardRequest = new Request(webRequest.url, {
        method: webRequest.method,
        headers: forwardHeaders,
        body: forwardBody,
        signal: abortController.signal,
      });
      const webResponse = await runWithHostedDispatch(
        {
          baseUrl: dashboardBaseUrl(),
          token,
          notifyCatalogChange,
          reader: !auth.scopes.includes("projects:write"),
          widgetOrigin: process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL
            ? new URL(publicBaseUrl()).origin
            : "https://mcp.applaunchflow.com",
          builder: /^https:\/\/(?:api\.lovable\.dev|lovable\.dev|replit\.com)\//i.test(auth.clientId) ||
            /\b(?:lovable|replit)\b/i.test(request.headers["user-agent"] ?? ""),
          claude: auth.clientId.startsWith("https://claude.ai/") ||
            /claude|anthropic/i.test(request.headers["user-agent"] ?? ""),
          onError: (error) => {
            const category = protocolErrorCategory(error);
            if (!diagnostics.errorCategory || category !== "transport_error") {
              diagnostics.errorCategory = category;
            }
          },
        },
        () =>
          withWidgetFallback(
            /^Cursor\//i.test(request.headers["user-agent"] || ""),
            () => mcpHandler.fetch(forwardRequest, { authInfo: auth }),
          ),
      );
      await writeWebResponse(webResponse, response, abortController.signal);
    } catch (error) {
      diagnostics.errorCategory = protocolErrorCategory(error);
      if (diagnostics.errorCategory === "request_body_too_large") {
        if (!response.headersSent) {
          json(response, 413, {
            jsonrpc: "2.0",
            error: {
              code: -32600,
              message: "Request body exceeds 36 MiB. Send fewer files per request or use HTTPS source URLs for larger assets.",
            },
            id: null,
          });
        }
        return;
      }
      console.error(
        JSON.stringify({
          event: "mcp_transport_error",
          requestId,
          errorCategory: diagnostics.errorCategory,
        }),
      );
      if (!response.headersSent) {
        json(response, 500, {
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    } finally {
      response.off("close", onClose);
    }
  }, typeof auth.extra?.userId === "string" ? {
    userId: auth.extra.userId,
    clientName: mcpClientName(request.headers["user-agent"]),
  } : undefined);
}

export function createHttpServer() {
  process.env.APPLAUNCHFLOW_MCP_REMOTE = "1";

  const refreshCatalog = createCatalogRefresh();
  const mcpHandler = createMcpHandler(
    () => {
      const dispatch = currentHostedDispatch();
      if (!dispatch) throw new Error("Missing hosted request context");
      return createAppLaunchFlowServer(
        { baseUrl: dispatch.baseUrl, token: dispatch.token },
        {
          hosted: true,
          notifyCatalogChange: dispatch.notifyCatalogChange,
          reader: dispatch.reader,
        },
      );
    },
    {
      legacy: "stateless",
      maxRequestBodySize: MAX_MCP_BODY_BYTES,
      onerror: (error) => {
        currentHostedDispatch()?.onError(error);
      },
    },
  );
  const handleRequest = async (
    request: IncomingMessage,
    response: ServerResponse,
  ) => {
    const baseUrl = publicBaseUrl(request);
    let url: URL;
    try {
      url = new URL(request.url || "/", baseUrl);
    } catch {
      json(response, 400, { error: "Bad request" });
      return;
    }

    if (request.method === "GET" && url.pathname.startsWith("/widget-assets/")) {
      if (await serveWidgetAsset(url.pathname, new URL(dashboardBaseUrl()).origin, response)) return;
    }

    if (request.method === "GET" && url.pathname === "/healthz") {
      json(response, 200, {
        ok: true,
        service: "applaunchflow-mcp",
        version: SERVICE_VERSION,
        commitSha: sourceCommitSha(),
      });
      return;
    }

    if (
      request.method === "GET" &&
      url.pathname === "/.well-known/openai-apps-challenge"
    ) {
      const token = process.env.OPENAI_APPS_CHALLENGE_TOKEN?.trim();
      if (!token) {
        json(response, 404, { error: "Challenge token not configured" });
        return;
      }

      response.writeHead(200, {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
      });
      response.end(token);
      return;
    }

    if (
      request.method === "GET" &&
      (url.pathname === "/.well-known/oauth-protected-resource" ||
        url.pathname === "/.well-known/oauth-protected-resource/mcp")
    ) {
      json(response, 200, {
        resource: resourceIdentifier(request),
        authorization_servers: [dashboardBaseUrl()],
        scopes_supported: await supportedScopes(),
        bearer_methods_supported: ["header"],
        resource_documentation: `${dashboardBaseUrl()}/docs/mcp`,
      });
      return;
    }

    if (url.pathname === "/mcp") {
      await handleMcp(request, response, refreshCatalog, mcpHandler);
      return;
    }

    json(response, 404, { error: "Not found" });
  };
  const server = createServer((request, response) => {
    void handleRequest(request, response).catch((error) => {
      console.error(
        JSON.stringify({
          event: "mcp_request_error",
          errorCategory: errorCategory(error),
        }),
      );
      if (response.headersSent) response.destroy();
      else json(response, 500, { error: "Internal server error" });
    });
  });
  server.once("close", () => {
    void mcpHandler.close().catch(() => undefined);
  });
  server.keepAliveTimeout = HTTP_KEEP_ALIVE_TIMEOUT_MS;
  server.headersTimeout = HTTP_HEADERS_TIMEOUT_MS;
  server.requestTimeout = 0;
  return server;
}

async function main() {
  requireMcpAnalyticsConfig();
  const port = Number(process.env.PORT || DEFAULT_PORT);
  const server = createHttpServer();
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 10_000).unref();
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  server.listen(port, "0.0.0.0", () => {
    console.log(`AppLaunchFlow MCP HTTP server listening on port ${port}`);
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  void main();
}
