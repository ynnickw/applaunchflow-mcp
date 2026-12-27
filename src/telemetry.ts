export class ToolInputError extends Error {
  constructor(
    public readonly code:
      | "READ_BEFORE_EDIT_REQUIRED"
      | "HOSTED_FILE_PATH_UNSUPPORTED"
      | "INVALID_UPLOAD_INPUT"
      | "INVALID_TOOL_INPUT"
      | "CONFIRMATION_REQUIRED",
    message: string,
  ) {
    super(message);
  }
}

export function invalid(message: string): never {
  throw new ToolInputError("INVALID_TOOL_INPUT", message);
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

const ERROR_CATEGORY_LIST = [
  "read_before_edit_required",
  "hosted_file_path_unsupported",
  "cancelled",
  "timeout",
  "validation",
  "unauthorized",
  "forbidden",
  "payment_required",
  "not_found",
  "conflict",
  "rate_limited",
  "upstream_error",
  "unknown",
] as const;

export type ErrorCategory = (typeof ERROR_CATEGORY_LIST)[number];

const ERROR_CATEGORIES: ReadonlySet<string> = new Set(ERROR_CATEGORY_LIST);

function isErrorCategory(value: unknown): value is ErrorCategory {
  return typeof value === "string" && ERROR_CATEGORIES.has(value);
}

export function errorCategory(error: unknown): ErrorCategory {
  const value = record(error);
  if (isErrorCategory(value.category)) return value.category;
  if (
    value.code === "INVALID_UPLOAD_INPUT" ||
    value.code === "INVALID_TOOL_INPUT" ||
    value.code === "CONFIRMATION_REQUIRED" ||
    value.name === "ZodError"
  )
    return "validation";
  if (value.code === "READ_BEFORE_EDIT_REQUIRED")
    return "read_before_edit_required";
  if (value.code === "HOSTED_FILE_PATH_UNSUPPORTED")
    return "hosted_file_path_unsupported";
  if (value.code === "REQUEST_CANCELLED") return "cancelled";
  if (value.code === "UPSTREAM_TIMEOUT") return "timeout";
  if (value.name === "AbortError") return "cancelled";
  if (value.name === "TimeoutError") return "timeout";
  switch (value.status) {
    case 400:
    case 422:
      return "validation";
    case 401:
      return "unauthorized";
    case 402:
      return "payment_required";
    case 403:
      return "forbidden";
    case 404:
      return "not_found";
    case 409:
      return "conflict";
    case 429:
      return "rate_limited";
  }
  if (
    typeof value.status === "number" &&
    value.status >= 500 &&
    value.status <= 599
  ) {
    return "upstream_error";
  }
  return "unknown";
}

export function toolErrorCategory(result: unknown): ErrorCategory {
  return errorCategory(record(record(result).structuredContent).error);
}

export type ProtocolErrorCategory =
  | "request_body_too_large"
  | "unsupported_protocol_version"
  | "invalid_jsonrpc"
  | "invalid_json"
  | "unacceptable_response_type"
  | "unsupported_media_type"
  | "transport_error";

export function protocolErrorCategory(error: unknown): ProtocolErrorCategory {
  const value = record(error);
  if (value.name === "RequestBodyTooLargeError" && value.status === 413)
    return "request_body_too_large";
  const message = error instanceof Error ? error.message : "";
  if (/unsupported protocol version/i.test(message))
    return "unsupported_protocol_version";
  if (/invalid json-rpc/i.test(message)) return "invalid_jsonrpc";
  if (/invalid json/i.test(message)) return "invalid_json";
  if (message.startsWith("Not Acceptable:"))
    return "unacceptable_response_type";
  if (message.startsWith("Unsupported Media Type:"))
    return "unsupported_media_type";
  return "transport_error";
}

const RPC_METHOD_LIST = [
  "server/discover",
  "initialize",
  "ping",
  "tools/list",
  "tools/call",
  "resources/list",
  "resources/templates/list",
  "resources/read",
  "prompts/list",
  "prompts/get",
  "notifications/initialized",
  "notifications/cancelled",
  "notifications/progress",
  "logging/setLevel",
  "completion/complete",
  "subscriptions/listen",
] as const;

export type KnownRpcMethod = (typeof RPC_METHOD_LIST)[number];
export type SafeRpcMethod = KnownRpcMethod | "other";

const METHODS: ReadonlySet<string> = new Set(RPC_METHOD_LIST);

function isKnownRpcMethod(value: unknown): value is KnownRpcMethod {
  return typeof value === "string" && METHODS.has(value);
}

export function safeRpcMethod(method: unknown): SafeRpcMethod | undefined {
  if (typeof method !== "string") return undefined;
  return isKnownRpcMethod(method) ? method : "other";
}

// EXTERNAL(railway): Railway closes SSE streams around 900s; classify near-limit aborts separately while retaining HTTP 499.
const RAILWAY_SSE_STREAM_LIMIT_MS = 895_000;

export function abortedRequestCompletion(
  rpcMethod: string | undefined,
  durationMs: number,
  headersSent: boolean,
): "aborted" | "subscription_disconnected" | "subscription_lifetime_limit" {
  if (rpcMethod !== "subscriptions/listen" || !headersSent) return "aborted";
  return durationMs >= RAILWAY_SSE_STREAM_LIMIT_MS
    ? "subscription_lifetime_limit"
    : "subscription_disconnected";
}
