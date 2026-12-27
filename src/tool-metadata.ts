import {compactCatalog,grouped,type Member} from "./compact-catalog.js";
import type {
  ListToolsResult,
  McpServer,
  ToolAnnotations,
} from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  requestTelemetry,
  requestErrorCategory,
  runWithRequestSignal,
  needsWidgetFallback,
} from "./request-context.js";
import { galleryResult, galleryToolMeta, galleryTools } from "./ui/preview-gallery.js";
import { cursorWidgetResult } from "./widget-result.js";
import { captureMcpTool } from "./mcp-analytics.js";
import { toolErrorCategory } from "./telemetry.js";

const readOnly: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const createOrAppend: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
};

const overwriteOrDelete: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
};

const openWorldCreate: ToolAnnotations = {
  ...createOrAppend,
  openWorldHint: true,
};

export const TOOL_ANNOTATIONS: Record<string, ToolAnnotations> = {
  open_design:createOrAppend,inspect_design:readOnly,edit_design:createOrAppend,preview_design:readOnly,review_design:readOnly,save_design:overwriteOrDelete,
  inspect_store: { ...readOnly, openWorldHint: true },
  prepare_store_change: { ...readOnly, openWorldHint: true, idempotentHint: false },
  apply_store_change: { ...overwriteOrDelete, openWorldHint: true },
  get_editing_reference: readOnly,
  get_editor_options: readOnly,
  search_screenshot_inspiration: { ...readOnly, openWorldHint: true },
  get_screenshot_inspiration: { ...readOnly, openWorldHint: true },
  get_design_profile: readOnly,
  save_design_profile: { ...overwriteOrDelete, idempotentHint: true },
  get_project_artwork: { ...createOrAppend, idempotentHint: true },
  review_screenshot_design: readOnly,
  fit_device:readOnly, fit_headline:readOnly,suggest_magnifier:readOnly,
  screenshot_draft:createOrAppend, compare_screenshot_designs:{...readOnly,idempotentHint:false},
  browse_editor_catalog: readOnly,
  preview_editor_catalog: readOnly,
  list_export_formats: readOnly,
  render_screenshots: { ...createOrAppend, idempotentHint: true },
  list_release_renders: readOnly,
  cancel_release_render: { ...overwriteOrDelete, idempotentHint: true },
  rename_variant: { ...overwriteOrDelete, idempotentHint: true },
  get_release_render: readOnly,
  list_projects: readOnly,
  browse_projects: readOnly,
  get_project: readOnly,
  create_project: openWorldCreate,
  delete_project: overwriteOrDelete,
  upload_screenshots: { ...overwriteOrDelete, openWorldHint: true },
  list_illustrations: readOnly,
  list_assets: readOnly,
  browse_assets: readOnly,
  list_asset_folders: readOnly,
  delete_assets: overwriteOrDelete,
  replace_asset: overwriteOrDelete,
  create_asset_folder: createOrAppend,
  rename_asset_folder: overwriteOrDelete,
  delete_asset_folder: overwriteOrDelete,
  move_assets: overwriteOrDelete,
  set_asset_folder_locale: overwriteOrDelete,
  upload_asset: openWorldCreate,
  prepare_asset_upload: createOrAppend,
  compose_screenshot_layout: readOnly,
  prepare_screenshot_styles: createOrAppend,
  apply_screenshot_style: createOrAppend,
  list_source_screenshots: readOnly,
  view_screenshot: readOnly,
  preview_layout: readOnly,
  preview_screenshot_set: readOnly,
  list_fonts: readOnly,
  apply_locale_screenshots: overwriteOrDelete,
  sync_layout: overwriteOrDelete,
  search_stock_photos: { ...readOnly, openWorldHint: true },
  import_stock_photo: openWorldCreate,
  store_review_snapshot: createOrAppend,
  view_review_snapshot: overwriteOrDelete,
  get_layout: readOnly,
  save_layout: overwriteOrDelete,
  transform_layout: overwriteOrDelete,
  browse_templates: readOnly,
  prepare_social_graphics_styles: createOrAppend,
  apply_social_graphics_style: createOrAppend,
  browse_social_templates: readOnly,
  get_graphics: readOnly,
  get_graphics_format: readOnly,
  preview_graphics: readOnly,
  browse_promo_concepts: readOnly,
  save_graphics: overwriteOrDelete,
  save_graphics_format: overwriteOrDelete,
  translate_graphics: overwriteOrDelete,
  list_graphics_translations: readOnly,
  transform_graphics: overwriteOrDelete,
  update_graphics_settings: overwriteOrDelete,
  render_graphics: createOrAppend,
  generate_promo_video: createOrAppend,
  get_promo_video_generation: readOnly,
  apply_promo_video_candidate: overwriteOrDelete,
  get_promo_video: readOnly,
  update_promo_video: overwriteOrDelete,
  clear_promo_video: overwriteOrDelete,
  translate_promo_video: overwriteOrDelete,
  review_promo_video: readOnly,
  plan_promo_motion: readOnly,
  preview_promo_video: readOnly,
  export_promo_video: { ...createOrAppend, idempotentHint: true },
  get_promo_video_export: readOnly,
  create_device_video: overwriteOrDelete,
  list_video_recordings: readOnly,
  generate_promo_video_motion: { ...readOnly, idempotentHint: false },
  translate_layouts: overwriteOrDelete,
  list_translations: readOnly,
  list_variants: readOnly,
  create_variant: createOrAppend,
  duplicate_variant: createOrAppend,
  set_active_variant: { ...createOrAppend, idempotentHint: true },
  delete_variant: overwriteOrDelete,
  get_aso_overview: readOnly,
  analyze_app_fit: createOrAppend,
  update_aso_group: overwriteOrDelete,
  list_keywords: readOnly,
  update_keywords: overwriteOrDelete,
  get_keyword_history: readOnly,
  research_keywords: { ...readOnly, idempotentHint: false },
  get_keyword_shortlist: readOnly,
  update_keyword_shortlist: overwriteOrDelete,
  get_competitors: readOnly,
  update_competitors: overwriteOrDelete,
  research_apps: readOnly,
  inspect_store_listing: readOnly,
  revise_store_listing: createOrAppend,
  get_aso_impact: readOnly,
  get_keyword_alerts: readOnly,
  update_keyword_alerts: overwriteOrDelete,
  show_aso_view: readOnly,
  load_aso_view: { ...readOnly, idempotentHint: false },
  get_website: readOnly,
  generate_website: createOrAppend,
  update_website: overwriteOrDelete,
  translate_website: overwriteOrDelete,
  manage_website_preview: {...overwriteOrDelete,openWorldHint:true},
  publish_website: {...overwriteOrDelete,openWorldHint:true},
  manage_website_domain: {...overwriteOrDelete,openWorldHint:true},
  manage_website_campaigns: {...overwriteOrDelete,openWorldHint:true},
  manage_website_visibility: {...overwriteOrDelete,openWorldHint:true},
  list_website_signups: readOnly,
  remove_website_signup: overwriteOrDelete,
  save_website_pages: overwriteOrDelete,
  save_website_custom_page: overwriteOrDelete,
  get_store_listing: readOnly,
  generate_store_listing: overwriteOrDelete,
  update_store_listing: overwriteOrDelete,
  translate_store_listing: overwriteOrDelete,
  get_capabilities: readOnly,
  get_plan_usage: readOnly,
};

export function withProjectIdAlias(inputSchema: unknown): {
  schema: unknown;
  aliased: boolean;
} {
  const shape = (inputSchema as { shape?: Record<string, z.ZodType> })?.shape;
  if (
    !(inputSchema instanceof z.ZodObject) ||
    !shape?.generationId ||
    shape.projectId
  )
    return { schema: inputSchema, aliased: false };
  const field = shape.generationId;
  const optional = field.safeParse(undefined).success;
  const note =
    "Project id: the same UUID as projectId from list_projects/get_project (generationId is its legacy name). You may pass projectId instead.";
  const base = (field as { description?: string }).description;
  const description = base && !/projectId/.test(base) ? `${note} ${base}` : base ?? note;
  const generationId = (optional ? field : field.optional()).describe(
    description,
  );
  const projectId = z
    .string()
    .uuid()
    .optional()
    .describe("Alias of generationId (the project id).");
  const object = inputSchema as z.ZodObject & {
    safeExtend?: (shape: Record<string, z.ZodType>) => z.ZodObject;
  };
  let schema = object.safeExtend
    ? object.safeExtend({ generationId, projectId })
    : object.extend({ generationId, projectId });
  if (!optional)
    schema = schema.refine(
      (value: Record<string, unknown>) =>
        Boolean(value.generationId || value.projectId),
      { message: "generationId (the project id) is required", path: ["generationId"] },
    ) as unknown as typeof schema;
  schema = schema.refine(
    (value: Record<string, unknown>) =>
      !value.generationId ||
      !value.projectId ||
      value.generationId === value.projectId,
    { message: "generationId and projectId must be the same project id", path: ["projectId"] },
  ) as unknown as typeof schema;
  return { schema, aliased: true };
}

export function resolveProjectIdAlias(args: unknown): unknown {
  if (!args || typeof args !== "object") return args;
  const { projectId, ...rest } = args as Record<string, unknown>;
  if (projectId === undefined) return args;
  return { ...rest, generationId: rest.generationId ?? projectId };
}

const IMAGE_RESULT_TOOLS = new Set([
  "edit_design","preview_design",
  "preview_layout",
  "preview_screenshot_set",
  "view_review_snapshot",
  "compare_screenshot_designs",
  "review_screenshot_design",
  "view_screenshot",
  "preview_promo_video",
  "preview_editor_catalog",
]);

const OAUTH_SECURITY_SCHEME = {
  type: "oauth2",
  scopes: [
    "projects:read",
    "projects:write",
    "assets:write",
    "generations:write",
  ],
};


const readerTools = new Set(["get_capabilities","list_projects","get_project","get_website","get_layout","list_variants","list_translations","get_editing_reference","preview_screenshot_set","list_source_screenshots","list_assets","list_asset_folders","list_fonts","list_illustrations","get_graphics","get_promo_video","browse_editor_catalog","get_editor_options"]);
function securitySchemeFor(name: string) {
  if (!["inspect_store", "prepare_store_change", "apply_store_change"].includes(name))
    return OAUTH_SECURITY_SCHEME;
  return {
    ...OAUTH_SECURITY_SCHEME,
    scopes: [
      ...OAUTH_SECURITY_SCHEME.scopes,
      "stores:read",
      ...(name === "inspect_store" ? [] : ["stores:write"]),
    ],
  };
}

const GENERIC_OUTPUT_SCHEMA = {
  success: z.boolean(),
  // EXTERNAL(cursor): Cursor validates structuredContent against the advertised output schema before forwarding to embedded apps.
  widgetDataJson: z.string().optional(),
  data: z.unknown().optional(),
  message: z.string().optional(),
  error: z.unknown().optional(),
};

const MAX_SAFE_INT = 9007199254740991;
const MIN_SAFE_INT = -9007199254740991;

const COMPOSITION_REFERENCE_TOOLS = new Set([
  "screenshot_draft",
  "preview_screenshot_set",
  "review_screenshot_design",
  "preview_layout",
  "open_design",
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isRedundantStringPropertyNames(value: unknown): boolean {
  if (!isPlainRecord(value)) return false;
  const keys = Object.keys(value);
  return keys.length === 1 && value.type === "string";
}

function isEmptyObject(value: unknown): boolean {
  return isPlainRecord(value) && Object.keys(value).length === 0;
}

export function compactJsonSchema(value: unknown, toolName?: string): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => compactJsonSchema(item, toolName));
  }
  if (!isPlainRecord(value)) return value;
  const stripUuidPattern =
    value.type === "string" &&
    value.format === "uuid" &&
    typeof value.pattern === "string";
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === "$schema") continue;
    if (stripUuidPattern && key === "pattern") continue;
    if (key === "maximum" && item === MAX_SAFE_INT) continue;
    if (key === "minimum" && item === MIN_SAFE_INT) continue;
    if (key === "propertyNames" && isRedundantStringPropertyNames(item)) continue;
    if (key === "additionalProperties" && isEmptyObject(item)) continue;
    if (
      key === "composition" &&
      toolName &&
      COMPOSITION_REFERENCE_TOOLS.has(toolName) &&
      isPlainRecord(item) &&
      item.type === "object" &&
      isPlainRecord(item.properties) &&
      "direction" in item.properties &&
      "panels" in item.properties
    ) {
      out[key] = {
        type: "object",
        description:
          "Gallery composition object (same schema as compose_screenshot_layout).",
      };
      continue;
    }
    if (
      key === "operations" &&
      toolName === "screenshot_draft" &&
      isPlainRecord(item) &&
      item.type === "array" &&
      isPlainRecord(item.items) &&
      "properties" in item.items
    ) {
      out[key] = {
        ...Object.fromEntries(
          Object.entries(item).filter(([k]) => k !== "items"),
        ),
        items: {
          type: "object",
          description:
            "Transform operation object (same schema as transform_layout.operations).",
        },
      };
      continue;
    }
    out[key] = compactJsonSchema(item, toolName);
  }
  return out;
}

const listedToolsCache = new Map<string, ListToolsResult["tools"]>();

export function clearListedToolsCache(): void {
  listedToolsCache.clear();
}

export function installToolMetadataPolicy(
  server: McpServer,
  options: { hosted?: boolean; notifyCatalogChange?: boolean; compact?:boolean; reader?:boolean } = {},
) {
  const members=new Map<string,Member>();
  const agentTools = new Set<string>();
  const registerTool = server.registerTool.bind(server);

  server.registerTool = ((
    name: string,
    config: Record<string, unknown>,
    callback: unknown,
  ) => {
    if (options.compact && name === "browse_projects") return;
    if(options.reader&&!readerTools.has(name))return;
    const annotations = TOOL_ANNOTATIONS[name];
    if (!annotations) {
      throw new Error(`Missing tool safety annotations for ${name}`);
    }

    const existingMeta = (config._meta || {}) as Record<string, unknown>;
    const visibility = (existingMeta.ui as { visibility?: string[] } | undefined)?.visibility;
    if (existingMeta["openai/visibility"] !== "private" && (!visibility || visibility.includes("model"))) {
      agentTools.add(name);
    }
    const alias = withProjectIdAlias(config.inputSchema);
    const originalCallback = callback as (
      ...args: unknown[]
    ) => unknown | Promise<unknown>;
    const toolCallback = alias.aliased
      ? (input: unknown, ...rest: unknown[]) =>
          originalCallback(resolveProjectIdAlias(input), ...rest)
      : originalCallback;
    const instrumentedCallback = async (...args: unknown[]) => {
      const startedAt = performance.now();
      const context = args[1] as
        { mcpReq?: { signal?: AbortSignal; id?: string | number } } | undefined;

      try {
        if (options.notifyCatalogChange && context?.mcpReq?.id !== undefined) {
          await server.server.notification(
            { method: "notifications/tools/list_changed" },
            { relatedRequestId: context.mcpReq.id },
          ).catch(() => undefined);
        }
        const result = await runWithRequestSignal(context?.mcpReq?.signal, () =>
          toolCallback(...args),
        );
        const isError =
          typeof result === "object" &&
          result !== null &&
          (result as { isError?: boolean }).isError === true;
        const log = isError ? console.warn : console.log;
        log(
          JSON.stringify({
            event: "mcp_tool",
            ...requestTelemetry(),
            tool: name,
            outcome: isError ? "error" : "success",
            durationMs: Math.round(performance.now() - startedAt),
            ...(isError ? { errorCategory: toolErrorCategory(result) } : {}),
          }),
        );
        void captureMcpTool({
          tool: name,
          outcome: isError ? "error" : "success",
          durationMs: Math.round(performance.now() - startedAt),
          ...(isError ? { category: toolErrorCategory(result) } : {}),
        });
        const displayed = galleryResult(name, result, args[0] as Record<string, unknown>, options.compact);
        return needsWidgetFallback() ? cursorWidgetResult(displayed) : displayed;
      } catch (error) {
        console.error(
          JSON.stringify({
            event: "mcp_tool",
            ...requestTelemetry(),
            tool: name,
            outcome: "exception",
            durationMs: Math.round(performance.now() - startedAt),
            errorCategory: requestErrorCategory(error, context?.mcpReq?.signal),
          }),
        );
        void captureMcpTool({
          tool: name,
          outcome: "exception",
          durationMs: Math.round(performance.now() - startedAt),
          category: requestErrorCategory(error, context?.mcpReq?.signal),
        });
        throw error;
      }
    };

    if(options.compact&&grouped(name)&&agentTools.has(name)){
      agentTools.delete(name);
      const input=alias.schema??config.inputSchema;
      const schema=input instanceof z.ZodType?input:z.object((input??{}) as z.ZodRawShape);
      members.set(name,{schema,handler:instrumentedCallback,description:String(config.description),annotations});
      return;
    }
    return registerTool(
      name,
      {
        ...config,
        title: typeof config.title === "string" ? config.title : name.replaceAll("_", " "),
        ...(alias.aliased ? { inputSchema: alias.schema } : {}),
        annotations: {
          ...((config.annotations || {}) as ToolAnnotations),
          ...annotations,
          title: typeof config.title === "string" ? config.title : name.replaceAll("_", " "),
        },
        // EXTERNAL(mcp-hosts): Structured-output clients can unwrap advertised JSON outputSchema and discard sibling image bytes.
        ...(IMAGE_RESULT_TOOLS.has(name)
          ? {}
          : { outputSchema: config.outputSchema || GENERIC_OUTPUT_SCHEMA }),
        _meta: {
          ...existingMeta,
          ...(galleryTools.has(name) ? galleryToolMeta : {}),
          ...(name === "preview_screenshot_set" || name === "list_translations" ? { "openai/widgetAccessible": true } : {}),
          ...(options.hosted
            ? { securitySchemes: [options.reader?{type:"oauth2",scopes:["projects:read"]}:securitySchemeFor(name)] }
            : {}),
        },
      } as never,
      instrumentedCallback as never,
    );
  }) as typeof server.registerTool;
  const cacheKey = `${options.hosted ? 1 : 0}:${options.compact ? 1 : 0}:${options.reader ? 1 : 0}`;
  return {
    agentTools,
    finish: () => {
      if (options.compact)
        compactCatalog(
          registerTool,
          agentTools,
          members,
          (action) => options.hosted ? { securitySchemes: [securitySchemeFor(action)] } : {},
        );
      const handlers = (
        server.server as unknown as {
          _requestHandlers?: Map<
            string,
            (request: unknown, extra: unknown) => Promise<ListToolsResult>
          >;
        }
      )._requestHandlers;
      const defaultListTools = handlers?.get("tools/list");
      if (!defaultListTools) return;
      server.server.setRequestHandler(
        "tools/list",
        async (request, extra): Promise<ListToolsResult> => {
          const cached = listedToolsCache.get(cacheKey);
          if (cached) return { tools: cached };
          const result = await defaultListTools(request, extra);
          const compacted = result.tools.map((tool) => ({
            ...tool,
            ...(tool.inputSchema
              ? {
                  inputSchema: compactJsonSchema(
                    tool.inputSchema,
                    tool.name,
                  ) as ListToolsResult["tools"][number]["inputSchema"],
                }
              : {}),
            ...(tool.outputSchema
              ? {
                  outputSchema: compactJsonSchema(
                    tool.outputSchema,
                  ) as ListToolsResult["tools"][number]["outputSchema"],
                }
              : {}),
          }));
          listedToolsCache.set(cacheKey, compacted);
          return { tools: compacted };
        },
      );
    },
  };
}
