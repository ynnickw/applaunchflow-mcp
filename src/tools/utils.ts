import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { ServerContext } from "@modelcontextprotocol/server";
import { AppLaunchFlowApiError } from "../client/api.js";
import { requestErrorCategory } from "../request-context.js";
import { ToolInputError } from "../telemetry.js";
import { limitRecovery, type ExportTarget } from "./limit-recovery.js";

const ignoreKeepaliveError = () => {};

export function startProgressHeartbeat(
  context: ServerContext | undefined,
  message: string,
  intervalMs = 8000,
): () => void {
  const progressToken = context?.mcpReq?._meta?.progressToken;
  const notify = context?.mcpReq?.notify;
  if (progressToken === undefined || typeof notify !== "function") {
    return () => {};
  }

  let progress = 0;
  const send = () => {
    progress += 1;
    void notify({
      method: "notifications/progress",
      params: { progressToken, progress, message },
    }).catch(ignoreKeepaliveError);
  };

  send();
  const interval = setInterval(send, intervalMs);
  interval.unref();

  return () => clearInterval(interval);
}

export type TemplateIdFilterResult =
  | { ok: true; filteredTemplateIds: string[] }
  | { ok: false; error: Error };

export function resolveRequestedTemplateIds(params: {
  requestedIds: readonly string[] | undefined;
  availableIds: ReadonlySet<string>;
  toolName: string;
  templateKind: string;
  registryKind: string;
  prepareToolName: string;
}): TemplateIdFilterResult {
  const {
    requestedIds,
    availableIds,
    toolName,
    templateKind,
    registryKind,
    prepareToolName,
  } = params;
  const filteredTemplateIds =
    requestedIds?.filter((id) => availableIds.has(id)) || [];
  const droppedTemplateIds =
    requestedIds?.filter((id) => !availableIds.has(id)) || [];

  if (droppedTemplateIds.length > 0) {
    console.error(
      `[${toolName}] Ignoring unknown template ids not in the registry: ${droppedTemplateIds.join(", ")}`,
    );
  }

  if (
    requestedIds &&
    requestedIds.length > 0 &&
    filteredTemplateIds.length === 0
  ) {
    return {
      ok: false,
      error: new Error(
        `None of the requested ${templateKind} match the available templates (${droppedTemplateIds.join(", ")}). ` +
          `The prepared catalog and the ${registryKind} may be out of sync — re-run ${prepareToolName} and pass its returned templateIds.`,
      ),
    };
  }

  return { ok: true, filteredTemplateIds };
}

const READ_RECEIPT_TTL_MS = 10 * 60 * 1000;
const consumedReadReceipts = new Map<string, number>();

export function consumeHostedReadReceipt(
  receipt: string | undefined,
  now = Date.now(),
): void {
  for (const [used, expiresAt] of consumedReadReceipts)
    if (expiresAt < now) consumedReadReceipts.delete(used);
  if (receipt) consumedReadReceipts.set(receipt, now + READ_RECEIPT_TTL_MS);
}

export function createHostedReadReceipt(
  target: string,
  bearerToken: string,
  now = Date.now(),
  revision?: string | null,
): string {
  const payload = Buffer.from(
    JSON.stringify({ target, issuedAt: now, nonce: randomUUID(), revision }),
  ).toString("base64url");
  const signature = createHmac("sha256", bearerToken)
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

export function hostedReadReceiptRevision(
  receipt: string,
): { expectedRevision?: string } {
  const { revision } = JSON.parse(
    Buffer.from(receipt.split(".")[0], "base64url").toString("utf8"),
  ) as { revision?: string | null };
  return revision ? { expectedRevision: revision } : {};
}

export function verifyHostedReadReceipt(
  receipt: string | undefined,
  target: string,
  bearerToken: string,
  now = Date.now(),
): receipt is string {
  if (!receipt || consumedReadReceipts.has(receipt)) return false;
  const [payload, signature, extra] = receipt.split(".");
  if (!payload || !signature || extra) return false;

  const expected = createHmac("sha256", bearerToken)
    .update(payload)
    .digest("base64url");
  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return false;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as {
      target?: unknown;
      issuedAt?: unknown;
    };
    return (
      decoded.target === target &&
      typeof decoded.issuedAt === "number" &&
      decoded.issuedAt <= now &&
      now - decoded.issuedAt <= READ_RECEIPT_TTL_MS
    );
  } catch {
    return false;
  }
}

export function hostedMcpEnabled(): boolean {
  return process.env.APPLAUNCHFLOW_MCP_REMOTE === "1";
}

export function ok(data: unknown, message?: string) {
  const serialized = typeof data === "string" ? data : JSON.stringify(data);
  const text = message ? `${message}\n\n${serialized}` : serialized;

  return {
    content: [
      {
        type: "text" as const,
        text,
      },
    ],
    structuredContent: {
      success: true,
      data,
      ...(message ? { message } : {}),
    },
  };
}

interface ValidationIssue {
  path?: Array<string | number> | string;
  message?: string;
  code?: string;
  expected?: unknown;
  received?: unknown;
  maximum?: unknown;
  minimum?: unknown;
}

function extractValidationIssues(error: unknown): ValidationIssue[] | null {
  if (!(error instanceof AppLaunchFlowApiError)) return null;
  const body = error.body as
    | { errors?: unknown; details?: unknown; error?: { details?: unknown } }
    | undefined;
  const details = body?.errors ?? body?.details ?? body?.error?.details;
  if (!Array.isArray(details)) return null;
  return details.filter(
    (issue): issue is ValidationIssue =>
      typeof issue === "object" && issue !== null,
  );
}

function formatValidationIssue(issue: ValidationIssue): string {
  const path = Array.isArray(issue.path)
    ? issue.path.join(".")
    : (issue.path ?? "");
  const where = path ? `\`${path}\`` : "(root)";
  const bounds = [
    issue.expected !== undefined
      ? `expected ${JSON.stringify(issue.expected)}`
      : null,
    issue.received !== undefined
      ? `received ${JSON.stringify(issue.received)}`
      : null,
    issue.maximum !== undefined ? `max ${JSON.stringify(issue.maximum)}` : null,
    issue.minimum !== undefined ? `min ${JSON.stringify(issue.minimum)}` : null,
  ]
    .filter(Boolean)
    .join(", ");
  const parts = [where, issue.message ?? issue.code ?? "invalid"];
  if (bounds) parts.push(`(${bounds})`);
  return `• ${parts.join(" — ")}`;
}

export function fail(error: unknown, target?: ExportTarget) {
  const issues = extractValidationIssues(error);
  const category = requestErrorCategory(error);
  const recovery = limitRecovery(error, target);

  const normalized =
    error instanceof AppLaunchFlowApiError
      ? {
          code:
            error.body?.error?.code ||
            error.body?.code ||
            `HTTP_${error.status}`,
          type: error.body?.error?.type || "server",
          message: error.body?.error?.message || error.message,
          status: error.status,
          details: error.body,
          ...(issues ? { issues } : {}),
          ...(recovery ? { recovery } : {}),
        }
      : {
          code:
            error instanceof ToolInputError
              ? error.code
              : category === "cancelled"
                ? "REQUEST_CANCELLED"
                : category === "timeout"
                  ? "UPSTREAM_TIMEOUT"
                  : "UNKNOWN",
          type: error instanceof ToolInputError ? "validation" : "server",
          message: error instanceof Error ? error.message : String(error),
        };

  const text = issues?.length
    ? [
        normalized.message,
        "Issues:",
        ...issues.map(formatValidationIssue),
      ].join("\n")
    : recovery
      ? `${normalized.message}\n${recovery.guidance}`
      : normalized.message;

  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text,
      },
    ],
    structuredContent: {
      success: false,
      error: normalized,
    },
  };
}

export function safeFail(error: unknown, message: string) {
  const category = requestErrorCategory(error);
  const result = fail(new Error(message));
  return {
    ...result,
    structuredContent: {
      success: false,
      error: {
        code:
          error instanceof ToolInputError ? error.code : category.toUpperCase(),
        type:
          category === "validation" || error instanceof ToolInputError
            ? "validation"
            : "server",
        category,
        message,
        ...(error instanceof AppLaunchFlowApiError
          ? { status: error.status }
          : {}),
      },
    },
  };
}
