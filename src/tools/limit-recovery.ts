import { AppLaunchFlowApiError } from "../client/api.js";

/**
 * Recovery guidance for plan, quota and rate-limit rejections. Without it an
 * agent cannot tell "upgrade or free a slot" from "retry later", and loops on
 * retries that can never succeed.
 */
export interface LimitRecovery {
  kind:
    | "variant_limit"
    | "project_limit"
    | "keyword_limit"
    | "competitor_limit"
    | "translation_limit"
    | "plan_limit"
    | "api_export_quota"
    | "api_plan_required"
    | "rate_limit";
  /** Whether repeating the same call later can succeed without user action. */
  retryable: boolean;
  guidance: string;
  /** Where the user changes plan or billing (absolute dashboard URL). */
  upgradeUrl?: string;
  dashboardUrl?: string;
  retryAfterSeconds?: number;
  retryAt?: string;
}

const GENERIC_CODES = new Set([
  "request_rejected",
  "upstream_error",
  "bad_request",
  "internal_error",
]);

/** Plan-gate wording used by editor routes that send no machine code. */
const PLAN_GATE_MESSAGE =
  /limit reached for your plan|requires a subscription|upgrade (?:your|to)|not included in your plan/;

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Dashboard home: plans and billing are in its account menu. */
export function billingUrl(baseUrl: string | undefined): string | undefined {
  if (!baseUrl) return undefined;
  try {
    return new URL("/", baseUrl).href;
  } catch {
    return undefined;
  }
}

export type ExportTarget = {
  editor?: "editor" | "graphics" | "promovideo";
  projectId: string;
  variantId?: string;
};

export function exportHandoff(
  baseUrl: string | undefined,
  reason: "plan" | "quota",
  target?: ExportTarget,
) {
  const home = billingUrl(baseUrl);
  const url =
    home && target
      ? new URL(
          target.editor
            ? "/" + target.editor
            : "/app/" + encodeURIComponent(target.projectId),
          home,
        )
      : undefined;
  if (url && target?.editor) {
    url.searchParams.set("projectId", target.projectId);
    if (target.variantId) url.searchParams.set("variantId", target.variantId);
  }
  const dashboardUrl = url?.href ?? home;
  const why =
    reason === "plan"
      ? "API exports require the Unlimited plan."
      : "Your monthly API export allowance is used up.";
  return {
    dashboardUrl,
    guidance: `${why} Open the saved design in the AppLaunchFlow dashboard${dashboardUrl ? " (" + dashboardUrl + ")" : ""} and choose Export. The dashboard will show any credits needed.`,
  };
}

export function limitRecovery(
  error: unknown,
  target?: ExportTarget,
): LimitRecovery | null {
  if (!(error instanceof AppLaunchFlowApiError)) return null;
  const body =
    error.body && typeof error.body === "object"
      ? (error.body as Record<string, any>)
      : {};
  const code = [
    text(body.error?.code),
    text(body.code),
    // Editor routes report some limits as a snake_case error string.
    /^[a-z]+(?:_[a-z]+)+$/.test(text(body.error)) ? text(body.error) : "",
    /^[a-z]+(?:_[a-z]+)+$/.test(text(body.detail)) ? text(body.detail) : "",
  ]
    .map((value) => value.toLowerCase())
    // Generic gateway codes carry no reason; the detail may.
    .find((value) => value && !GENERIC_CODES.has(value));
  const message = [text(body.detail), text(body.error), error.message]
    .join(" ")
    .toLowerCase();
  const upgradeUrl = billingUrl(error.baseUrl);
  const upgrade = upgradeUrl
    ? ` To raise the limit the user can upgrade their plan at ${upgradeUrl} (account menu → plans).`
    : " To raise the limit the user can upgrade their AppLaunchFlow plan.";
  const planLimit = (
    kind: LimitRecovery["kind"],
    guidance: string,
  ): LimitRecovery => ({
    kind,
    retryable: false,
    guidance: `${guidance}${upgrade} Retrying the same call will fail again.`,
    ...(upgradeUrl ? { upgradeUrl } : {}),
  });

  if (code === "variant_cap_reached")
    return {
      kind: "variant_limit",
      retryable: false,
      guidance:
        "The 30-variant paid cap for this project and content type has been reached. Reuse or edit an existing variant (list_variants). Do not suggest upgrading; do not delete any saved variant without explicit user approval.",
    };
  if (code === "variant_limit_reached")
    return planLimit(
      "variant_limit",
      "The Free plan's 2-variant limit for this project and content type is reached. Paid plans allow up to 30. Reuse or edit an existing variant (list_variants), or, only with the user's explicit approval, delete an unused one with delete_variant.",
    );
  if (code === "project_limit_reached")
    return planLimit(
      "project_limit",
      "The plan's project limit is reached. Work in an existing project (list_projects), or, only with the user's explicit approval, delete an unused project with delete_project.",
    );
  if (code === "keyword_limit")
    return planLimit(
      "keyword_limit",
      "The plan's tracked-keyword limit (keyword × country) would be exceeded; nothing was added. Add fewer keywords or countries, or, with the user's approval, stop tracking some with remove_keywords.",
    );
  if (code === "competitor_limit")
    return planLimit(
      "competitor_limit",
      "The plan's competitor limit would be exceeded; the list was not changed. Keep fewer competitors (remove_keyword_competitors).",
    );
  if (code === "api_export_quota_exhausted" || code === "api_pro_required") {
    const quota = code === "api_export_quota_exhausted";
    return {
      kind: quota ? "api_export_quota" : "api_plan_required",
      retryable: false,
      ...(upgradeUrl ? { upgradeUrl } : {}),
      ...exportHandoff(error.baseUrl, quota ? "quota" : "plan", target),
    };
  }
  const planGated =
    code === "plan_limit_reached" ||
    body.requiresUpgrade === true ||
    PLAN_GATE_MESSAGE.test(message);
  if (planGated && message.includes("translation"))
    return planLimit(
      "translation_limit",
      "Translations are limited by plan (Free has none; paid plans cap the number of languages). Translate fewer languages, or reuse languages that already exist (list_translations).",
    );
  if (planGated || code === "pro_required")
    return planLimit(
      "plan_limit",
      "This action is not included in the user's current plan or its limit is reached.",
    );
  if (
    error.status === 429 ||
    code === "rate_limit_exceeded" ||
    code === "rate_limited"
  ) {
    const retryAfterSeconds =
      typeof error.retryAfter === "number" &&
      Number.isSafeInteger(error.retryAfter) &&
      error.retryAfter > 0 &&
      error.retryAfter <= 86400
        ? error.retryAfter
        : undefined;
    const daily = code === "preview_daily_limit";
    const retryAt =
      daily && retryAfterSeconds
        ? new Date(Date.now() + retryAfterSeconds * 1000).toISOString()
        : undefined;
    const wait = retryAt
      ? `Retry after ${retryAt}.`
      : retryAfterSeconds
        ? `Wait ${retryAfterSeconds} s before retrying once.`
        : "The server did not provide a reset time. Try again later.";
    return {
      kind: "rate_limit",
      retryable: true,
      guidance: [
        daily
          ? "Daily server preview limit reached."
          : "Request limit reached.",
        wait,
        "Do not retry in a loop.",
        daily
          ? "For saved screenshots, use get_layout with language and previewOnly:true in a widget host, or open the dashboard editor. For unsaved drafts use preview_layout_local. These options use no server previews."
          : "",
      ]
        .join(" ")
        .trim(),
      ...(retryAfterSeconds ? { retryAfterSeconds } : {}),
      ...(retryAt ? { retryAt } : {}),
    };
  }
  return null;
}
