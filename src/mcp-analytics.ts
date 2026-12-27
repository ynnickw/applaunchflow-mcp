import { randomUUID } from "node:crypto";
import { requestAnalyticsIdentity } from "./request-context.js";
import { errorCategory, type ErrorCategory } from "./telemetry.js";

const MAX_IN_FLIGHT = 32;
const FAILURE_LOG_COOLDOWN_MS = 5 * 60_000;
let inFlight = 0;
let lastFailureLogAt = 0;

export type McpClientName = "Cursor" | "Claude" | "Codex" | "ChatGPT" | "Other";

type McpAnalyticsErrorType =
  | "validation"
  | "missing_context"
  | "permission"
  | "api_4xx"
  | "rate_limited"
  | "api_5xx"
  | "timeout"
  | "internal";

const ANALYTICS_ERROR_TYPES: Record<ErrorCategory, McpAnalyticsErrorType> = {
  validation: "validation",
  read_before_edit_required: "missing_context",
  hosted_file_path_unsupported: "validation",
  unauthorized: "permission",
  forbidden: "permission",
  payment_required: "api_4xx",
  not_found: "api_4xx",
  conflict: "api_4xx",
  rate_limited: "rate_limited",
  upstream_error: "api_5xx",
  timeout: "timeout",
  cancelled: "internal",
  unknown: "internal",
};

export function mcpClientName(userAgent: string | undefined): McpClientName {
  if (/cursor/i.test(userAgent ?? "")) return "Cursor";
  if (/claude/i.test(userAgent ?? "")) return "Claude";
  if (/codex/i.test(userAgent ?? "")) return "Codex";
  if (/openai|chatgpt/i.test(userAgent ?? "")) return "ChatGPT";
  return "Other";
}

export function requireMcpAnalyticsConfig() {
  const apiKey = process.env.APPLAUNCHFLOW_MCP_POSTHOG_KEY?.trim();
  const host = process.env.APPLAUNCHFLOW_MCP_POSTHOG_HOST?.trim();
  if (!apiKey || !host) {
    throw new Error(
      "Hosted MCP requires APPLAUNCHFLOW_MCP_POSTHOG_KEY and APPLAUNCHFLOW_MCP_POSTHOG_HOST",
    );
  }
  let origin: URL;
  try {
    origin = new URL(host);
  } catch {
    throw new Error("Invalid MCP PostHog host");
  }
  if (
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    origin.pathname !== "/"
  ) {
    throw new Error("Invalid MCP PostHog host");
  }
  return { apiKey, origin, endpoint: new URL("/i/v0/e/", origin) };
}

export async function captureMcpTool(args: {
  tool: string;
  outcome: "success" | "error" | "exception";
  durationMs: number;
  category?: string;
}): Promise<void> {
  const identity = requestAnalyticsIdentity();
  if (!identity || inFlight >= MAX_IN_FLIGHT) return;
  inFlight++;
  try {
    const { apiKey, endpoint } = requireMcpAnalyticsConfig();
    const isError = args.outcome !== "success";
    const category = isError
      ? errorCategory({ category: args.category })
      : undefined;
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(2000),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        event: "$mcp_tool_call",
        distinct_id: identity.userId,
        timestamp: new Date().toISOString(),
        properties: {
          $insert_id: randomUUID(),
          $process_person_profile: false,
          $mcp_server_name: "AppLaunchFlow",
          $mcp_client_name: identity.clientName,
          $mcp_tool_name: args.tool,
          $mcp_duration_ms: args.durationMs,
          $mcp_is_error: isError,
          ...(category
            ? {
                $mcp_error_type: ANALYTICS_ERROR_TYPES[category],
                error_category: category,
              }
            : {}),
        },
      }),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error("Analytics capture failed");
  } catch {
    const now = Date.now();
    if (now - lastFailureLogAt >= FAILURE_LOG_COOLDOWN_MS) {
      lastFailureLogAt = now;
      console.warn(JSON.stringify({ event: "mcp_analytics_unavailable" }));
    }
  } finally {
    inFlight--;
  }
}
