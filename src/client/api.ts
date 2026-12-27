import { randomUUID } from "node:crypto";
import type { AssetList } from "../contracts/index.js";
import { upstreamSignal } from "../request-context.js";

type QueryValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | Array<string | number | boolean>;

const DEFAULT_API_TIMEOUT_MS = 30_000;
const LONG_RUNNING_API_TIMEOUT_MS = 10 * 60_000;
const UPLOAD_TIMEOUT_MS = 2 * 60_000;
const CATALOG_CACHE_TTL_MS = 5 * 60_000;
const CATALOG_CACHE_MAX_ENTRIES = 32;
const TRANSIENT_RETRY_STATUSES = new Set([429, 502, 503, 504]);
const MAX_TRANSIENT_RETRY_AFTER_SEC = 5;

const catalogCache = new Map<string, { value: unknown; expiresAtMs: number }>();

export function clearCatalogCache(): void {
  catalogCache.clear();
}

function sleepWithSignal(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  query?: Record<string, QueryValue>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface McpCredentials {
  baseUrl: string;
  token: string;
}

export class AppLaunchFlowApiError extends Error {
  status: number;
  body: any;
  retryAfter?: number;
  requestId?: string;
  baseUrl?: string;

  constructor(message: string, status: number, body: any) {
    super(message);
    this.name = "AppLaunchFlowApiError";
    this.status = status;
    this.body = body;
  }
}

function buildSearchParams(query?: Record<string, QueryValue>): string {
  if (!query) {
    return "";
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) {
      continue;
    }
    if (Array.isArray(value)) {
      value.forEach((item) => params.append(key, String(item)));
      continue;
    }
    params.set(key, String(value));
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

export class AppLaunchFlowClient {
  credentials: McpCredentials;

  constructor(
    credentials: McpCredentials,
    private readonly options: { framePolicy?: "modern" } = {},
  ) {
    this.credentials = credentials;
  }

  private buildHeaders(extraHeaders?: Record<string, string>): Headers {
    const headers = new Headers(extraHeaders);
    headers.set("Authorization", `Bearer ${this.credentials.token}`);
    return headers;
  }

  async requestJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const versioned = officialApiPath(path);
    const url = new URL(versioned, this.credentials.baseUrl);
    const query = new URLSearchParams(buildSearchParams(options.query));
    for (const [key, value] of query) url.searchParams.append(key, value);
    if (url.origin !== new URL(this.credentials.baseUrl).origin)
      throw new Error("API paths must stay on the configured origin");
    const headers = this.buildHeaders(options.headers);

    const mutation = !["GET", "HEAD"].includes(options.method ?? "GET");
    if (mutation && !headers.has("Idempotency-Key"))
      headers.set("Idempotency-Key", randomUUID());
    if (mutation && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    const signal = upstreamSignal(
      options.timeoutMs ?? DEFAULT_API_TIMEOUT_MS,
      options.signal,
    );
    const hasCallerIdempotencyKey = Boolean(
      options.headers?.["Idempotency-Key"] ||
        options.headers?.["idempotency-key"],
    );
    const canRetryTransient = !mutation || hasCallerIdempotencyKey;
    const serializedBody = mutation
      ? JSON.stringify(options.body ?? {})
      : undefined;

    let response!: Response;
    for (let attempt = 0; attempt < 2; attempt++) {
      response = await fetch(url, {
        method: options.method || "GET",
        redirect: "error",
        headers,
        signal,
        body: serializedBody,
      });
      if (
        attempt === 0 &&
        canRetryTransient &&
        TRANSIENT_RETRY_STATUSES.has(response.status)
      ) {
        const retryHeader = response.headers.get("retry-after");
        const retrySec = retryHeader ? Number(retryHeader) : NaN;
        if (
          response.status !== 429 ||
          (Number.isFinite(retrySec) &&
            retrySec >= 0 &&
            retrySec <= MAX_TRANSIENT_RETRY_AFTER_SEC)
        ) {
          await response.body?.cancel();
          const delayMs =
            Number.isFinite(retrySec) && retrySec >= 0
              ? Math.min(retrySec * 1000, MAX_TRANSIENT_RETRY_AFTER_SEC * 1000)
              : 250;
          await sleepWithSignal(delayMs, signal);
          continue;
        }
      }
      break;
    }

    const contentType = response.headers.get("content-type") || "";
    const payload =
      response.status !== 204 &&
      (contentType.includes("application/json") ||
        contentType.includes("application/problem+json"))
        ? await response.json()
        : await response.text();

    if (!response.ok) {
      const message =
        typeof payload === "string"
          ? payload
          : payload?.detail ||
            payload?.error ||
            payload?.message ||
            `Request failed with status ${response.status}`;
      const error = new AppLaunchFlowApiError(
        message,
        response.status,
        payload,
      );
      const retry = response.headers.get("retry-after");
      error.retryAfter = retry ? Number(retry) : undefined;
      error.requestId = response.headers.get("x-request-id") ?? undefined;
      error.baseUrl = this.credentials.baseUrl;
      throw error;
    }

    return (
      payload &&
      typeof payload === "object" &&
      "data" in payload &&
      "meta" in payload
        ? payload.data
        : payload
    ) as T;
  }

  async createSignedUpload(args: {
    projectId: string;
    filename: string;
    contentType: string;
    deviceType?: "mobile" | "tablet" | "desktop" | "watch";
    platform?: "ios" | "android";
    fileType?:
      | "screenshot-overwrite-stage"
      | "illustration"
      | "logo"
      | "panorama"
      | "background"
      | "recording-library"
      | "promo-media"
      | "font";
  }) {
    return this.requestJson<{
      uploadUrl: string;
      path: string;
      fullPath: string;
      filename: string;
      subfolder: string;
    }>("/api/assets/upload/signed-url", {
      method: "POST",
      body: args,
    });
  }

  async uploadBinary(
    uploadUrl: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<void> {
    const response = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": contentType,
      },
      body: new Uint8Array(buffer),
      signal: upstreamSignal(UPLOAD_TIMEOUT_MS),
    });

    if (!response.ok) {
      await response.body?.cancel();
      throw new AppLaunchFlowApiError(
        `Upload failed with status ${response.status}`,
        response.status,
        undefined,
      );
    }
    await response.body?.cancel();
  }

  listAssets(projectId: string, offset?: number) {
    return this.requestJson<unknown>("/api/assets/list", {
      query: { projectId, offset },
    });
  }

  async listProjects() {
    const projects: any[] = [];
    let cursor: string | null = null;
    do {
      const page: { projects: any[]; nextCursor?: string | null } =
        await this.requestJson("/api/projects", { query: { cursor } });
      projects.push(...page.projects);
      cursor = page.nextCursor ?? null;
    } while (cursor);
    return { projects };
  }

  createProject(body: Record<string, unknown>) {
    return this.requestJson<{ project: any }>("/api/projects", {
      method: "POST",
      body,
    });
  }

  deleteProject(projectId: string) {
    return this.requestJson<{ success: true }>(`/api/projects/${projectId}`, {
      method: "DELETE",
    });
  }

  getProject(projectId: string) {
    return this.requestJson<any>(`/api/app/${projectId}`);
  }

  listProjectScreenshots(projectId: string) {
    return this.requestJson<{
      screenshotUrls: string[];
      paths: string[];
      platforms: Array<"ios" | "android">;
      deviceTypes: Array<"phone" | "tablet" | "desktop">;
      defaultPlatform: "ios" | "android";
    }>(`/api/projects/${projectId}/screenshots`);
  }

  generateLayouts(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/screenshots/generate", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  applyScreenshotTemplate(body: {
    generationId: string;
    catalogKey: string;
    templateId: string;
    paletteMode: "v1" | "v2";
  }) {
    return this.writeLayout("/api/screenshots/apply-template", body);
  }

  getLayout(query: {
    generationId: string;
    language?: string;
    variantId?: string;
    sign?: boolean;
  }) {
    return this.requestJson<any>("/api/translations", {
      query: {
        generationId: query.generationId,
        language: query.language,
        variantId: query.variantId,
        sign: query.sign ? 1 : undefined,
      },
    });
  }

  private framePolicyHeaders() {
    return this.options.framePolicy
      ? { "X-AppLaunchFlow-Frame-Policy": this.options.framePolicy }
      : undefined;
  }

  private writeLayout(path: string, body: Record<string, unknown>) {
    return this.requestJson<any>(path, {
      method: "POST",
      headers: this.framePolicyHeaders(),
      body,
    });
  }

  saveLayout(body: Record<string, unknown>) {
    return this.writeLayout("/api/translations", body);
  }

  transformLayout(body: Record<string, unknown>) {
    return this.writeLayout("/api/mcp/transform", body);
  }

  screenshotDirections(direction?: string) {
    return this.requestJson<Record<string, unknown>>("/api/v1/screenshots/compose", {query: {direction}});
  }

  composeScreenshotLayout(body: Record<string, unknown>) {
    return this.requestJson<{layout: { screens: Record<string, unknown>[] }; warnings: string[]}>(
      "/api/v1/screenshots/compose", { method: "POST", body, headers: this.framePolicyHeaders() },
    );
  }

  renderScreenshotPreview(body: Record<string, unknown>) {
    return this.requestJson<{
      previewId: string;
      status: "ready" | "pending" | "failed" | "expired";
      reason?: string;
      screen?:number;
      elementId?:string;
      assetType?:string;
      image?: string;
      screens?: number[];
    }>("/api/v1/screenshots/preview", {
      method: "POST",
      headers: body.layout ? this.framePolicyHeaders() : undefined,
      body: { ...body, clientPreview: true, serverPreview: true },
    });
  }

  prepareScreenshotPreview(body: Record<string, unknown>) {
    return this.requestJson<{
      projectId: string;
      variantId: string | null;
      draft: boolean;
      browserPreview?: { token: string; expiresAt: string };
      render?: Awaited<ReturnType<AppLaunchFlowClient["renderScreenshotPreview"]>>;
      clientLayout: { screens: unknown[] };
      screens: number[];
      assetIssues?: string[];
      warnings?: string[];
      language: string;
      platform: string;
      device: string;
      size: string;
      formatId: string | null;
    }>("/api/v1/screenshots/preview", {
      method: "POST",
      headers: body.layout ? this.framePolicyHeaders() : undefined,
      body: { ...body, clientPreview: true },
    });
  }

  listFonts(query: { projectId: string; query?: string; limit?: number }) {
    return this.requestJson<any>("/api/v1/fonts", { query });
  }

  registerCustomFont(body: {
    projectId: string;
    path: string;
    name?: string;
    weight?: string;
    style?: "normal" | "italic";
  }) {
    return this.requestJson<any>("/api/v1/fonts", { method: "POST", body });
  }

  bulkApplyScreenshots(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/screenshots/bulk-apply", {
      method: "POST",
      body,
      timeoutMs: 120_000,
    });
  }

  syncLayoutTranslations(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/v1/translations/sync", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  searchStockPhotos(
    provider: "pexels" | "unsplash",
    query: Record<string, string | number | undefined>,
  ) {
    return this.requestJson<any>(`/api/${provider}/search`, { query });
  }

  importStockPhoto(
    provider: "pexels" | "unsplash",
    body: Record<string, unknown>,
  ) {
    return this.requestJson<any>(`/api/${provider}/import`, {
      method: "POST",
      body,
      timeoutMs: 60_000,
    });
  }

  private async cachedPublicCatalog<T>(path: string): Promise<T> {
    const key = `${this.credentials.baseUrl}\0${path}`;
    const now = Date.now();
    const cached = catalogCache.get(key);
    if (cached && cached.expiresAtMs > now) {
      return cached.value as T;
    }
    const value = await this.requestJson<T>(path);
    if (catalogCache.size >= CATALOG_CACHE_MAX_ENTRIES) {
      const oldest = catalogCache.keys().next().value;
      if (oldest !== undefined) catalogCache.delete(oldest);
    }
    catalogCache.set(key, { value, expiresAtMs: now + CATALOG_CACHE_TTL_MS });
    return value;
  }

  listTemplates() {
    return this.cachedPublicCatalog<{ templates: any[] }>("/api/mcp/templates");
  }

  listSocialTemplates() {
    return this.cachedPublicCatalog<{ templates: any[] }>(
      "/api/mcp/social-templates",
    );
  }

  getPromoVideo(generationId: string, variantId?: string, language?: string) {
    return this.requestJson<any>("/api/promovideo/load", {
      query: { generationId, variantId, language },
    });
  }

  createDeviceVideo(body: Record<string, unknown>, idempotencyKey?: string) {
    return this.requestJson<{ variantId: string; durationInFrames: number }>(
      "/api/v1/promovideo/create-device-only",
      {
        method: "POST",
        body,
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
      },
    );
  }

  listVideoRecordings(projectId: string, includeMetadata: boolean) {
    return this.requestJson<{
      media: Array<{ path: string; kind: "image" | "video" }>;
    }>("/api/v1/assets/recordings", {
      query: { projectId, includeMetadata: includeMetadata ? "true" : undefined },
      timeoutMs: includeMetadata ? 90_000 : undefined,
    });
  }

  generatePromoVideoMotion(body: {
    generationId: string;
    prompt: string;
    deviceKind: "phone" | "tablet" | "laptop";
  }) {
    return this.requestJson<{
      motion: {
        label: string;
        description: string;
        keyframes: unknown[];
        duration: number;
      };
    }>("/api/v1/promovideo/generate-motion", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  translatePromoVideo(body: {
    generationId: string;
    variantId?: string;
    targetLanguages: string[];
  }) {
    return this.requestJson<any>("/api/promovideo/translate", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  previewPromoVideo(body: Record<string, unknown>) {
    return this.requestJson<{
      mimeType: string;
      png: string;
      [key: string]: unknown;
    }>("/api/promovideo/preview", {
      method: "POST",
      body,
      timeoutMs: 3 * 60_000,
    });
  }

  exportPromoVideo(body: Record<string, unknown>, idempotencyKey: string) {
    return this.requestJson<any>("/api/promovideo/export", {
      method: "POST",
      body,
      headers: { "Idempotency-Key": idempotencyKey },
      timeoutMs: 2 * 60_000,
    });
  }

  getExport(exportId: string) {
    return this.requestJson<any>(`/api/exports/${encodeURIComponent(exportId)}`);
  }

  getDownloadLink(path: string) {
    return this.requestJson<{ url: string; expiresAt?: string }>(path);
  }

  generatePromoVideo(body: Record<string, unknown>, generationJobId?: string) {
    return this.requestJson<any>("/api/promovideo/generate", {
      method: "POST",
      body,
      ...(generationJobId
        ? {
            headers: {
              Prefer: "respond-async",
              "X-Generation-Job-Id": generationJobId,
              "Idempotency-Key": generationJobId,
            },
          }
        : {}),
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  getDesignProfile(projectId: string) {
    return this.requestJson<{ projectId: string; profile: Record<string, unknown> | null }>(
      "/api/v1/screenshots/design-profile",
      { query: { projectId } },
    );
  }

  saveDesignProfile(projectId: string, profile: Record<string, unknown> | null) {
    return this.requestJson<{ projectId: string; profile: Record<string, unknown> | null }>(
      "/api/v1/screenshots/design-profile",
      { method: "POST", body: { projectId, profile } },
    );
  }

  getScreenshotIllustrations(projectId: string, previews = false) {
    return this.requestJson<{
      enabled: boolean;
      pack: {
        urls: string[];
        layerPaths?: string[];
        contentBounds?: Array<{ x: number; y: number; width: number; height: number }>;
      } | null;
      previews?: Array<{ mimeType: string; data: string } | null>;
    }>(`/api/projects/${projectId}/screenshot-illustrations`, {
      query: previews ? { previews: "1" } : undefined,
    });
  }

  generateIllustrationPack(
    projectId: string,
    prompt: string,
    generationJobId: string,
    screenshotUrls: string[] = [],
  ) {
    return this.requestJson<{ generationJobId?: string; skipped?: boolean; urls?: string[] }>(
      "/api/illustrations/generate",
      {
        method: "POST",
        body: { purpose: "screenshot-pack", count: 4, projectId, prompt, screenshotUrls },
        headers: {
          Prefer: "respond-async",
          "X-Generation-Job-Id": generationJobId,
          "Idempotency-Key": generationJobId,
        },
      },
    );
  }

  getGenerationJob(projectId: string, generationJobId: string) {
    return this.requestJson<{
      job: {
        generation_id: string;
        operation: string;
        status: string;
        response_body?: { candidateKey?: string; candidates?: unknown[] };
        error?: string;
        response_status?: number;
      };
    }>("/api/generation-jobs", { query: { projectId, id: generationJobId } });
  }

  updatePromoVideo(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/promovideo/update", {
      method: "POST",
      body,
    });
  }

  clearPromoVideo(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/promovideo/clear", {
      method: "POST",
      body,
    });
  }

  lookupAppStore(id: string, country = "us") {
    return this.requestJson<any>("/api/itunes/lookup", {
      query: { id, country },
      headers: {},
    });
  }

  translateLayouts(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/screenshots/translate", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  listVariants(generationId: string, contentType: string) {
    return this.requestJson<any>("/api/variants", {
      query: { generationId, contentType },
    });
  }

  createVariant(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/variants", {
      method: "POST",
      body,
    });
  }

  renameVariant(variantId: string, label: string) {
    return this.requestJson<{ variant: { id: string; label: string } }>(`/api/variants/${variantId}`, {
      method: "PATCH",
      body: { label },
    });
  }

  switchVariant(variantId: string) {
    return this.requestJson<any>(`/api/variants/${variantId}`, {
      method: "PATCH",
      body: { isActive: true },
    });
  }

  duplicateVariant(variantId: string) {
    return this.requestJson<any>(`/api/variants/${variantId}/duplicate`, {
      method: "POST",
    });
  }

  deleteVariant(variantId: string) {
    return this.requestJson<any>(`/api/variants/${variantId}`, {
      method: "DELETE",
    });
  }

  getGraphics(projectId: string, variantId?: string, language?: string) {
    return this.requestJson<any>("/api/graphics", {
      query: { projectId, variantId, language },
    });
  }

  getGraphicsFormat(
    projectId: string,
    format: string,
    variantId?: string,
    language?: string,
    browserPreview?: boolean,
  ) {
    return this.requestJson<any>("/api/graphics", {
      query: {
        projectId,
        variantId,
        format,
        language,
        browserPreview: browserPreview ? "true" : undefined,
      },
    });
  }

  translateGraphics(body: {
    generationId: string;
    variantId?: string;
    targetLanguages: string[];
  }) {
    return this.requestJson<any>("/api/graphics/translate", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  listGraphicsTranslations(projectId: string, variantId?: string) {
    return this.requestJson<{
      variantId: string | null;
      sourceLanguage: string;
      availableLanguages: string[];
    }>("/api/graphics/translations", { query: { projectId, variantId } });
  }

  transformGraphics(body: Record<string, unknown>) {
    return this.writeLayout("/api/graphics/transform", body);
  }

  updateGraphicsSettings(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/graphics/settings", {
      method: "POST",
      body,
    });
  }

  renderGraphics(mode: "preview" | "export", body: Record<string, unknown>) {
    return this.requestJson<any>(`/api/graphics/${mode}`, {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  async fetchArtifactBytes(url: string, maxBytes = 4_000_000): Promise<Buffer> {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.hostname !== "localhost")
      throw new Error("Artifact URLs must use https");
    const response = await fetch(parsed, {
      redirect: "error",
      signal: upstreamSignal(DEFAULT_API_TIMEOUT_MS),
    });
    if (!response.ok)
      throw new Error(`Artifact download failed with status ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > maxBytes) throw new Error("Artifact too large to inline");
    return bytes;
  }

  generateGraphics(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/graphics/generate", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  applyGraphicsTemplate(body: {
    generationId: string;
    catalogKey: string;
    templateId: string;
    primaryFormat: string;
    paletteMode: "v1" | "v2";
  }) {
    return this.writeLayout("/api/graphics/apply-template", body);
  }

  saveGraphics(body: Record<string, unknown>) {
    return this.writeLayout("/api/graphics", body);
  }

  saveGraphicsFormat(body: Record<string, unknown>) {
    return this.writeLayout("/api/graphics/format", body);
  }

  getWebsite(generationId: string, variantId?: string) {
    return this.requestJson<any>("/api/website", {
      query: { generationId, variantId },
    });
  }

  updateWebsite(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/website", {
      method: "POST",
      body,
    });
  }

  getAsoCopy(generationId: string, variantId?: string) {
    return this.requestJson<any>("/api/aso/copy", {
      query: { generationId, variantId },
    });
  }

  generateAsoCopy(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/aso/copy", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  updateAsoCopy(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/aso/copy", {
      method: "PUT",
      body,
    });
  }

  translateAsoCopy(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/aso/translate", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  suggestCompetitors(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/aso/competitors/suggest", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  listSharedIllustrations(query?: {
    category?: string;
    style?: string;
    search?: string;
    limit?: number;
    offset?: number;
    source?: string;
  }) {
    return this.requestJson<any>("/api/illustrations/shared", { query });
  }

  listProjectIllustrations(projectId: string) {
    return this.requestJson<any>("/api/illustrations/list", {
      query: { projectId },
    });
  }

  listKeywords(query: {
    projectId: string;
    detail?: "compact" | "full" | "identities";
    country?: string;
    lang?: string;
    q?: string;
    storeProvider?: "app_store" | "google_play";
  }) {
    return this.requestJson<any>("/api/v1/intelligence/keywords", { query });
  }

  applyKeywordChanges(body: {
    projectId: string;
    keywords?: string[];
    countries?: Array<{ country: string; lang: string }>;
    targets?: Array<{
      storeProvider: "app_store" | "google_play";
      appId?: string | null;
    }>;
    removeIds?: string[];
    mirrors?: Array<{
      from: "app_store" | "google_play";
      to: "app_store" | "google_play";
    }>;
  }) {
    return this.requestJson<{ ok: true; trackedCount: number }>(
      "/api/v1/intelligence/keywords/changes",
      { method: "POST", body },
    );
  }

  getKeywordHistory(query: {
    projectId: string;
    trackedKeywordId: string;
    storeProvider?: "app_store" | "google_play";
    appId?: string;
    view?: "positions" | "turnover";
  }) {
    return this.requestJson<any>("/api/v1/intelligence/keywords/history", {
      query,
    });
  }

  inspectKeyword(query: {
    projectId: string;
    keyword: string;
    storeProvider?: "app_store" | "google_play";
    country?: string;
    lang?: string;
    appDetails?: "deferred";
  }) {
    return this.requestJson<any>("/api/v1/intelligence/inspect", { query });
  }

  discoverKeywords(query: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
    country?: string;
    lang?: string;
    limit?: number;
    focus?: string;
    auto?: "0" | "1";
  }) {
    return this.requestJson<any>("/api/v1/intelligence/discover", { query });
  }

  suggestKeywords(body: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
    country?: string;
    lang?: string;
    excludeKeywords?: string[];
  }) {
    return this.requestJson<any>("/api/v1/intelligence/keywords/suggest", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  getKeywordGap(query: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
    country?: string;
    lang?: string;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/gap", { query });
  }

  getRankedKeywords(query: {
    sort?: string; dir?:string;
    projectId: string;
    storeProvider?: "app_store" | "google_play";
    appId?: string;
    country?: string;
    lang?: string;
    q?: string;
    limit?: number;
    offset?: number;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/ranked", { query });
  }

  scoreKeywords(query: {
    projectId: string;
    keyword: string[];
    storeProvider?: "app_store" | "google_play";
    country?: string;
    lang?: string;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/keywords/scores", {
      query,
    });
  }

  getKeywordTypeahead(query: {
    lang?:string;
    projectId: string;
    q: string;
    storeProvider?: "app_store" | "google_play";
    country?: string;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/typeahead", { query });
  }

  getIntelligenceMarkets(query: { projectId: string }) {
    return this.requestJson<any>("/api/v1/intelligence/markets", { query });
  }

  getMarketOverview(query: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
    country?: string;
    lang?: string;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/market-overview", {
      query,
    });
  }

  translateKeywords(body: {
    projectId: string;
    storeProvider: "app_store" | "google_play";
    keywords: string[];
    fromLang: string;
    country: string;
    lang: string;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/keywords/translate", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  getKeywordShortlist(query: { projectId: string }) {
    return this.requestJson<any>("/api/v1/intelligence/shortlist", { query });
  }

  updateKeywordShortlist(body: Record<string, unknown>) {
    return this.requestJson<any>("/api/v1/intelligence/shortlist", {
      method: "POST",
      body,
    });
  }

  listKeywordCompetitors(query: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
  }) {
    return this.requestJson<any>("/api/v1/intelligence/competitors", { query });
  }

  replaceKeywordCompetitors(body: {
    projectId: string;
    appIds: string[];
    storeProvider: "app_store" | "google_play";
  }) {
    return this.requestJson<any>("/api/v1/intelligence/competitors", {
      method: "PUT",
      body,
    });
  }

  suggestKeywordCompetitors(query: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
  }) {
    return this.requestJson<any>("/api/v1/intelligence/competitors/suggested", {
      query,
    });
  }

  getCompetitorRatings(query: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
    country?: string;
    days?: number;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/ratings", { query });
  }

  researchApps(query: {
    projectId: string;
    view: "catalog" | "niche" | "momentum" | "developer" | "chart" | "signals";
    apps?: string;
    storeProvider?: "app_store" | "google_play";
    country?: string;
    lang?: string;
    q?: string;
    phrases?: string;
    preferred?: string;
    metric?: string;
    days?: "7" | "30";
    chart?: "top_free" | "top_paid" | "top_grossing";
    genre?: string;
    appId?: string;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/app-research", { query });
  }

  getStoreCharts(query: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
    country?: string;
    chart?: "top_free" | "top_paid" | "top_grossing";
    genre?: string;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/charts", { query });
  }

  getListingCoverage(query: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
    country?: string;
    lang?: string;
    comparison?: "0" | "1";
  }) {
    return this.requestJson<any>("/api/v1/intelligence/listing-coverage", {
      query,
    });
  }

  getListingHistory(query: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
    appId?: string;
    country?: string;
    lang?: string;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/listings", { query });
  }

  previewListingRevision(body: {
    projectId: string;
    variantId: string;
    storeProvider: "app_store" | "google_play";
    country: string;
    language: string;
    keywords?: string[];
  }) {
    return this.requestJson<any>("/api/v1/intelligence/listing-revision", {
      method: "POST",
      body,
      timeoutMs: LONG_RUNNING_API_TIMEOUT_MS,
    });
  }

  saveListingRevision(body: { projectId: string; token: string; keywords?: string }) {
    return this.requestJson<any>("/api/v1/intelligence/listing-revision", {
      method: "PUT",
      body,
    });
  }

  getReleaseImpact(query: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
    country?: string;
    version?: string;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/release-impact", {
      query,
    });
  }

  getStorePerformance(query: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
    country?: string;
    source?: string;
    end?: string;
    length?: number;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/store-performance", {
      query,
    });
  }

  getKeywordAlerts(query: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
  }) {
    return this.requestJson<any>("/api/v1/intelligence/alerts", { query });
  }

  updateKeywordAlerts(body: {
    projectId: string;
    storeProvider?: "app_store" | "google_play";
    enabled: boolean;
    threshold?: number;
    notifyTop10?: boolean;
    rankWindow?: number | null;
    competitorAlerts?: boolean;
    weeklyDigest?: boolean;
  }) {
    return this.requestJson<any>("/api/v1/intelligence/alerts", {
      method: "PUT",
      body,
    });
  }

  getApiUsage() {
    return this.requestJson<{
      periodExports?: number;
      pro: boolean;
      unlimited: boolean;
      limit: number;
      used: number;
      remaining: number | null;
      periodStart: string;
      resetsAt: string;
    }>("/api/v1/account/usage");
  }

  async listProjectAssetFolder(projectId: string, folder: string) {
    if (folder === "illustrations") {
      return this.listProjectIllustrations(projectId);
    }
    const result: AssetList = { projectId, assets: [], truncated: false };
    let offset = 0;
    let more: boolean;
    do {
      const page = await this.requestJson<AssetList>("/api/assets/list", {
        query: { projectId, offset },
      });
      result.assets.push(
        ...page.assets.filter((asset) => asset.path.startsWith(`${folder}/`)),
      );
      more = page.truncated;
      offset += 100;
    } while (more);
    return result;
  }
}

export function officialApiPath(path: string) {
  if (path.startsWith("/api/v1/")) return path;
  return path
    .replace(/^\/api\/mcp\/transform(?=\?|$)/, "/api/v1/designs/transform")
    .replace(/^\/api\/mcp\/review-snapshot(?=\?|$)/, "/api/v1/review-snapshots")
    .replace(
      /^\/api\/mcp\/(social-templates|templates)(?=\/|\?|$)/,
      "/api/v1/$1",
    )
    .replace(/^\/api\/app\//, "/api/v1/projects/")
    .replace(/^\/api\/(?!v1\/)/, "/api/v1/");
}
