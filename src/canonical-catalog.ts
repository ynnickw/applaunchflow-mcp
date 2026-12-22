import { z } from "zod";
import type { McpServer, ToolAnnotations } from "@modelcontextprotocol/server";
import { fail, ok } from "./tools/utils.js";
import { ToolInputError } from "./telemetry.js";
import { PROMO_VIDEO_PICKER_URI } from "./ui/promo-video-picker.js";
import { pickerToolMeta } from "./ui/picker-resource.js";

export type MemberHandler = (
  input: unknown,
  context: unknown,
) => Promise<unknown>;

export interface CatalogMember {
  schema: z.ZodType;
  handler: MemberHandler;
  description: string;
  annotations: ToolAnnotations;
}

const uuid = z.string().uuid();
const storeProvider = z.enum(["app_store", "google_play"]).optional();

const READ_ONLY: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const WRITE_DESTRUCTIVE: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
};

export const RETIRED_LEGACY_TOOLS = new Set([
  "get_layout",
  "save_layout",
  "transform_layout",
  "screenshot_draft",
  "get_graphics",
  "get_graphics_format",
  "save_graphics",
  "save_graphics_format",
  "get_promo_video",
  "update_promo_video",
  "preview_layout",
  "compare_screenshot_designs",
  "review_screenshot_design",
]);

interface ConsolidatedSpec {
  name: string;
  title: string;
  description: string;
  members: readonly string[];
  annotations: ToolAnnotations;
  widgetAccessible?: boolean;
  extraMeta?: Record<string, unknown>;
  imageResult?: boolean;
  schema: z.ZodObject<z.ZodRawShape>;
  route: (args: Record<string, unknown>) => {
    target: string;
    input: Record<string, unknown>;
  };
}

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined),
  );
}

export const CONSOLIDATED_SPECS: readonly ConsolidatedSpec[] = [
  {
    name: "list_media",
    title: "List Project Media and Assets",
    description:
      "Lists project assets, source screenshots, screenshot folders, shared or project illustrations, available font families, or uploaded video recordings. Select kind to choose which library to inspect. Read-only.",
    members: [
      "list_assets",
      "list_source_screenshots",
      "list_asset_folders",
      "list_illustrations",
      "list_fonts",
      "list_video_recordings",
    ],
    annotations: READ_ONLY,
    widgetAccessible: true,
    schema: z.strictObject({
      kind: z.enum([
        "assets",
        "source_screenshots",
        "folders",
        "illustrations",
        "fonts",
        "recordings",
      ]),
      projectId: uuid.optional(),
      offset: z.number().int().min(0).max(100000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
      source: z.enum(["shared", "project"]).optional(),
      category: z.string().optional(),
      search: z.string().optional(),
      style: z.string().optional(),
      librarySource: z.string().optional(),
      query: z.string().optional(),
      includeMetadata: z.boolean().optional(),
    }),
    route: (args) => {
      const { kind, ...rest } = args;
      const map: Record<string, string> = {
        assets: "list_assets",
        source_screenshots: "list_source_screenshots",
        folders: "list_asset_folders",
        illustrations: "list_illustrations",
        fonts: "list_fonts",
        recordings: "list_video_recordings",
      };
      return { target: map[String(kind)]!, input: stripUndefined(rest) };
    },
  },
  {
    name: "manage_asset_folder",
    title: "Manage Asset Folders",
    description:
      "Creates, renames, deletes, binds locales on, or moves screenshots between device- and platform-scoped asset folders without altering storage paths or saved designs.",
    members: [
      "create_asset_folder",
      "rename_asset_folder",
      "delete_asset_folder",
      "set_asset_folder_locale",
      "move_assets",
    ],
    annotations: WRITE_DESTRUCTIVE,
    schema: z.strictObject({
      action: z.enum(["create", "rename", "delete", "set_locale", "move"]),
      projectId: uuid,
      folderId: uuid.nullable().optional(),
      name: z.string().trim().min(1).max(60).optional(),
      deviceType: z.enum(["mobile", "tablet", "desktop", "watch"]).optional(),
      platform: z.enum(["ios", "android"]).optional(),
      locale: z
        .string()
        .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/)
        .nullable()
        .optional(),
      paths: z.array(z.string().min(1).max(1024)).min(1).max(50).optional(),
    }),
    route: (args) => {
      const { action, ...rest } = args;
      const map: Record<string, string> = {
        create: "create_asset_folder",
        rename: "rename_asset_folder",
        delete: "delete_asset_folder",
        set_locale: "set_asset_folder_locale",
        move: "move_assets",
      };
      return { target: map[String(action)]!, input: stripUndefined(rest) };
    },
  },
  {
    name: "editor_catalog",
    title: "Inspect Editor Catalog and Options",
    description:
      "Browses 3D devices, calibrated handheld poses, Widescreen TV, vector elements, curated illustrations, social proof modes, spotlights, artwork effects, visual contact sheets, or per-node editor options. Read-only.",
    members: [
      "browse_editor_catalog",
      "preview_editor_catalog",
      "get_editor_options",
    ],
    annotations: READ_ONLY,
    imageResult: true,
    schema: z.strictObject({
      mode: z.enum(["browse", "preview", "options"]),
      section: z.string().optional(),
      family: z.string().optional(),
      appearance: z.string().optional(),
      orientation: z.string().optional(),
      category: z.string().optional(),
      search: z.string().optional(),
      offset: z.number().int().min(0).optional(),
      limit: z.number().int().min(1).max(100).optional(),
      sheet: z.string().optional(),
      handheldVariant: z.string().optional(),
      nodeType: z.string().optional(),
      include: z.array(z.string()).optional(),
    }),
    route: (args) => {
      const { mode, ...rest } = args;
      const map: Record<string, string> = {
        browse: "browse_editor_catalog",
        preview: "preview_editor_catalog",
        options: "get_editor_options",
      };
      return { target: map[String(mode)]!, input: stripUndefined(rest) };
    },
  },
  {
    name: "measure_design",
    title: "Measure Device, Headline, and Magnifier Fit",
    description:
      "Computes safe device bounds, headline font sizing that avoids wrapping or clipping, or calibrated magnifier callout coordinates for a screenshot layout. Read-only.",
    members: ["fit_device", "fit_headline", "suggest_magnifier"],
    annotations: READ_ONLY,
    schema: z.strictObject({
      kind: z.enum(["fit_device", "fit_headline", "suggest_magnifier"]),
      display: z.record(z.string(), z.unknown()).optional(),
      target: z.record(z.string(), z.unknown()).optional(),
      position: z.record(z.string(), z.unknown()).optional(),
      scale: z.number().optional(),
      text: z.string().optional(),
      width: z.number().optional(),
      height: z.number().optional(),
      maxSize: z.number().optional(),
      em: z.boolean().optional(),
      font: z.string().optional(),
      weight: z.union([z.string(), z.number()]).optional(),
      crop: z.record(z.string(), z.unknown()).optional(),
      screenshotId: z.string().optional(),
      targetWidth: z.number().optional(),
      previewMeasurement: z.record(z.string(), z.unknown()).optional(),
      projectedCapture: z.record(z.string(), z.unknown()).optional(),
    }),
    route: (args) => {
      const { kind, ...rest } = args;
      return { target: String(kind), input: stripUndefined(rest) };
    },
  },
  {
    name: "screenshot_inspiration",
    title: "Search and Inspect Screenshot Inspiration",
    description:
      "Searches curated App Store screenshot inspiration by query, category, or reference app, or fetches full screens for one catalog appId. Read-only.",
    members: ["search_screenshot_inspiration", "get_screenshot_inspiration"],
    annotations: { ...READ_ONLY, openWorldHint: true },
    schema: z.strictObject({
      mode: z.enum(["search", "get"]),
      similarTo: z.string().optional(),
      query: z.string().optional(),
      categories: z.array(z.string()).optional(),
      prefer: z.array(z.string()).optional(),
      limit: z.number().int().min(1).max(20).optional(),
      screensPerApp: z.number().int().min(1).max(10).optional(),
      includeImages: z.boolean().optional(),
      excludeAppIds: z.array(z.string()).optional(),
      templateDevice: z.string().optional(),
      appId: z.string().optional(),
      screens: z.array(z.number().int().min(0)).optional(),
      size: z.string().optional(),
    }),
    route: (args) => {
      const { mode, ...rest } = args;
      return {
        target:
          mode === "get"
            ? "get_screenshot_inspiration"
            : "search_screenshot_inspiration",
        input: stripUndefined(rest),
      };
    },
  },
  {
    name: "sync_design",
    title: "Sync Layout, Locale Screenshots, or Graphics Formats",
    description:
      "Re-syncs translated screenshot layouts from source, maps locale-specific screenshot folders onto localized layouts, updates social graphics primary format and iOS/Android platform, or syncs one social graphics format across other formats.",
    members: [
      "sync_layout",
      "apply_locale_screenshots",
      "update_graphics_settings",
      "transform_graphics",
    ],
    annotations: WRITE_DESTRUCTIVE,
    schema: z.strictObject({
      action: z.enum([
        "sync_layout",
        "apply_locale_screenshots",
        "update_graphics_settings",
        "sync_graphics_formats",
      ]),
      projectId: uuid,
      variantId: uuid.optional(),
      language: z.string().trim().min(1).optional(),
      fillMissingImages: z.boolean().optional(),
      translateChangedText: z.boolean().optional(),
      languages: z.array(z.string()).optional(),
      deviceType: z.enum(["mobile", "tablet", "desktop", "watch"]).optional(),
      platform: z.enum(["ios", "android"]).optional(),
      localeFolders: z.record(z.string(), z.string()).optional(),
      screenshotPathsByLanguage: z
        .record(z.string(), z.array(z.string()))
        .optional(),
      screenshotPaths: z.array(z.string()).optional(),
      preview: z.boolean().optional(),
      primaryFormat: z.string().optional(),
      syncFrom: z.string().optional(),
      formats: z.array(z.string()).optional(),
    }),
    route: (args) => {
      const { action, ...rest } = args;
      return {
        target:
          action === "sync_graphics_formats"
            ? "transform_graphics"
            : String(action),
        input: stripUndefined(rest),
      };
    },
  },
  {
    name: "review_promo_video",
    title: "Review Promo Video or Plan Motion",
    description:
      "Renders on-device review frames for a saved promo video (strip, scenes, or transition) or generates an unsaved read-only motion plan proposal with preview frames. Read-only.",
    members: ["review_promo_video", "plan_promo_motion"],
    annotations: READ_ONLY,
    extraMeta: {
      ...pickerToolMeta(PROMO_VIDEO_PICKER_URI),
      "openai/widgetAccessible": true,
    },
    schema: z.strictObject({
      mode: z.enum(["review", "plan_motion"]).default("review"),
      projectId: uuid,
      variantId: uuid.optional(),
      language: z.string().trim().min(1).optional(),
      reviewKind: z.enum(["strip", "scenes", "transition"]).optional(),
      scenes: z.array(z.number().int().min(0)).optional(),
      transitionIndex: z.number().int().min(0).optional(),
      previewFormat: z.string().optional(),
      goal: z.string().optional(),
      intensity: z.enum(["subtle", "balanced", "dynamic"]).optional(),
      speed: z.number().optional(),
    }),
    route: (args) => {
      const { mode, reviewKind, ...rest } = args;
      if (mode === "plan_motion") {
        return { target: "plan_promo_motion", input: stripUndefined(rest) };
      }
      return {
        target: "review_promo_video",
        input: stripUndefined({
          ...rest,
          ...(reviewKind ? { mode: reviewKind } : {}),
        }),
      };
    },
  },
  {
    name: "manage_variant",
    title: "Manage Content Variants",
    description:
      "Creates an empty variant, duplicates an existing variant, renames a variant, switches the active variant, or permanently deletes a variant (requires confirm:true).",
    members: [
      "create_variant",
      "duplicate_variant",
      "rename_variant",
      "set_active_variant",
      "delete_variant",
    ],
    annotations: WRITE_DESTRUCTIVE,
    schema: z.strictObject({
      action: z.enum([
        "create",
        "duplicate",
        "rename",
        "set_active",
        "delete",
      ]),
      projectId: uuid.optional(),
      contentType: z
        .enum([
          "screenshots",
          "socialGraphics",
          "promoVideo",
          "asoCopy",
          "website",
          "appIcon",
        ])
        .optional(),
      variantId: uuid.optional(),
      label: z.string().trim().min(1).max(120).optional(),
      confirm: z.literal(true).optional(),
    }),
    route: (args) => {
      const { action, ...rest } = args;
      const map: Record<string, string> = {
        create: "create_variant",
        duplicate: "duplicate_variant",
        rename: "rename_variant",
        set_active: "set_active_variant",
        delete: "delete_variant",
      };
      return { target: map[String(action)]!, input: stripUndefined(rest) };
    },
  },
  {
    name: "list_translations",
    title: "List Translations",
    description:
      "Lists available language translations and source-language metadata for screenshot layouts or social graphics variants. Read-only.",
    members: ["list_translations", "list_graphics_translations"],
    annotations: READ_ONLY,
    widgetAccessible: true,
    schema: z.strictObject({
      target: z.enum(["screenshots", "graphics"]).default("screenshots"),
      projectId: uuid,
      variantId: uuid.optional(),
    }),
    route: (args) => {
      const { target, ...rest } = args;
      return {
        target:
          target === "graphics"
            ? "list_graphics_translations"
            : "list_translations",
        input: stripUndefined(rest),
      };
    },
  },
  {
    name: "translate_content",
    title: "Translate Project Content",
    description:
      "Translates screenshot layouts, social graphics, promo videos, or store listing copy into target languages using AI while preserving layout structure. Subject to translation allowances.",
    members: [
      "translate_layouts",
      "translate_graphics",
      "translate_promo_video",
      "translate_store_listing",
    ],
    annotations: WRITE_DESTRUCTIVE,
    schema: z.strictObject({
      target: z.enum(["screenshots", "graphics", "video", "store_listing"]),
      projectId: uuid,
      variantId: uuid.optional(),
      targetLanguages: z.array(z.string().min(2).max(35)).min(1).max(100),
      layouts: z.array(z.enum(["mobile", "tablet", "desktop"])).optional(),
      targetStore: storeProvider,
    }),
    route: (args) => {
      const { target, ...rest } = args;
      const map: Record<string, string> = {
        screenshots: "translate_layouts",
        graphics: "translate_graphics",
        video: "translate_promo_video",
        store_listing: "translate_store_listing",
      };
      return { target: map[String(target)]!, input: stripUndefined(rest) };
    },
  },
  {
    name: "inspect_jobs",
    title: "Inspect Render and Video Jobs",
    description:
      "Lists screenshot release render jobs, polls a release render with optional waitSeconds, checks promo video candidate generation status, or retrieves a promo video export download URL. Read-only.",
    members: [
      "list_release_renders",
      "get_release_render",
      "get_promo_video_generation",
      "get_promo_video_export",
    ],
    annotations: READ_ONLY,
    schema: z.strictObject({
      kind: z.enum([
        "list_renders",
        "render",
        "promo_generation",
        "promo_export",
      ]),
      projectId: uuid.optional(),
      renderId: uuid.optional(),
      generationJobId: z.string().optional(),
      replaceVariantId: uuid.optional(),
      exportId: uuid.optional(),
      waitSeconds: z.number().int().min(0).max(45).optional(),
      limit: z.number().int().min(1).max(100).optional(),
      cursor: z.string().min(1).optional(),
    }),
    route: (args) => {
      const { kind, ...rest } = args;
      const map: Record<string, string> = {
        list_renders: "list_release_renders",
        render: "get_release_render",
        promo_generation: "get_promo_video_generation",
        promo_export: "get_promo_video_export",
      };
      return { target: map[String(kind)]!, input: stripUndefined(rest) };
    },
  },
  {
    name: "manage_store_listing",
    title: "Generate or Update Store Listing Text",
    description:
      "Generates new App Store/Google Play ASO listing copy in a variant or patches source and existing localized listing fields within store character limits. Does not publish to stores.",
    members: ["generate_store_listing", "update_store_listing"],
    annotations: WRITE_DESTRUCTIVE,
    schema: z.strictObject({
      action: z.enum(["generate", "update"]),
      projectId: uuid,
      variantId: uuid.optional(),
      targetStore: storeProvider,
      competitorAppIds: z.array(z.string().min(1).max(255)).max(20).optional(),
      competitorStoreProvider: storeProvider,
      replaceVariantId: uuid.optional(),
      fields: z.record(z.string(), z.unknown()).optional(),
      translations: z
        .record(z.string(), z.record(z.string(), z.unknown()))
        .optional(),
    }),
    route: (args) => {
      const { action, ...rest } = args;
      return {
        target:
          action === "generate"
            ? "generate_store_listing"
            : "update_store_listing",
        input: stripUndefined(rest),
      };
    },
  },
  {
    name: "inspect_keywords",
    title: "Inspect Tracked Keywords and Competitors",
    description:
      "Lists tracked ASO keywords and ranks, lists tracked competitors, suggests new keywords or competitor apps, or retrieves rank time-series history for one tracked keyword. Read-only.",
    members: [
      "list_keywords",
      "list_keyword_competitors",
      "suggest_keywords",
      "suggest_keyword_competitors",
      "get_keyword_history",
    ],
    annotations: READ_ONLY,
    schema: z.strictObject({
      view: z.enum([
        "tracked",
        "competitors",
        "suggest_keywords",
        "suggest_competitors",
        "history",
      ]),
      projectId: uuid.optional(),
      storeProvider,
      trackedKeywordId: uuid.optional(),
      appId: z.string().min(1).optional(),
    }),
    route: (args) => {
      const { view, ...rest } = args;
      const map: Record<string, string> = {
        tracked: "list_keywords",
        competitors: "list_keyword_competitors",
        suggest_keywords: "suggest_keywords",
        suggest_competitors: "suggest_keyword_competitors",
        history: "get_keyword_history",
      };
      return { target: map[String(view)]!, input: stripUndefined(rest) };
    },
  },
  {
    name: "manage_keywords",
    title: "Add or Remove Tracked Keywords and Competitors",
    description:
      "Adds or removes tracked ASO keywords across storefronts or adds and removes tracked competitor apps for a project's store.",
    members: [
      "add_keywords",
      "remove_keywords",
      "add_keyword_competitors",
      "remove_keyword_competitors",
    ],
    annotations: WRITE_DESTRUCTIVE,
    schema: z.strictObject({
      action: z.enum([
        "add_keywords",
        "remove_keywords",
        "add_competitors",
        "remove_competitors",
      ]),
      projectId: uuid,
      keywords: z.array(z.string().min(1).max(100)).min(1).max(100).optional(),
      trackedKeywordIds: z.array(uuid).max(500).optional(),
      storeProvider,
      country: z
        .string()
        .regex(/^[A-Za-z]{2}$/)
        .optional(),
      lang: z.string().min(2).max(16).optional(),
      countries: z
        .array(
          z.union([
            z.string().regex(/^[A-Za-z]{2}$/),
            z.strictObject({
              country: z.string().regex(/^[A-Za-z]{2}$/),
              lang: z.string().min(2).max(16),
            }),
          ]),
        )
        .max(50)
        .optional(),
      appId: z.string().min(1).optional(),
      appIds: z.array(z.string().min(1).max(255)).min(1).max(50).optional(),
    }),
    route: (args) => {
      const { action, ...rest } = args;
      const map: Record<string, string> = {
        add_keywords: "add_keywords",
        remove_keywords: "remove_keywords",
        add_competitors: "add_keyword_competitors",
        remove_competitors: "remove_keyword_competitors",
      };
      return { target: map[String(action)]!, input: stripUndefined(rest) };
    },
  },
  {
    name: "save_website",
    title: "Save Website Pages or Custom Markdown Page",
    description:
      "Saves legal pages, links, and SEO metadata or creates/replaces a custom Markdown page by slug on a saved website draft using expectedUpdatedAt optimistic concurrency.",
    members: ["save_website_pages", "save_website_custom_page"],
    annotations: WRITE_DESTRUCTIVE,
    schema: z.strictObject({
      mode: z.enum(["pages", "custom_page"]),
      projectId: uuid,
      variantId: uuid,
      expectedUpdatedAt: z.iso.datetime({ offset: true }).optional(),
      pages: z.record(z.string(), z.unknown()).optional(),
      page: z
        .strictObject({
          slug: z.string().max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
          title: z.string().trim().min(1).max(120),
          markdown: z.string().trim().min(1).max(20000),
        })
        .optional(),
    }),
    route: (args) => {
      const { mode, ...rest } = args;
      return {
        target:
          mode === "custom_page"
            ? "save_website_custom_page"
            : "save_website_pages",
        input: stripUndefined(rest),
      };
    },
  },
];

const MEMBER_TO_SPEC = new Map<string, ConsolidatedSpec>();
for (const spec of CONSOLIDATED_SPECS) {
  for (const member of spec.members) {
    MEMBER_TO_SPEC.set(member, spec);
  }
}

export const CONSOLIDATED_ANNOTATIONS: Record<string, ToolAnnotations> =
  Object.fromEntries(
    CONSOLIDATED_SPECS.map((spec) => [spec.name, spec.annotations]),
  );

export function canonicalMemberTarget(name: string): string | undefined {
  return MEMBER_TO_SPEC.get(name)?.name;
}

export function isConsolidatedMember(name: string): boolean {
  return MEMBER_TO_SPEC.has(name);
}

export function registerConsolidatedCatalog(
  register: McpServer["registerTool"],
  agentTools: Set<string>,
  members: Map<string, CatalogMember>,
  meta: Record<string, unknown>,
  outputSchemas: { widget: unknown; compactObject: unknown },
) {
  for (const spec of CONSOLIDATED_SPECS) {
    const activeMembers = spec.members.filter((m) => members.has(m));
    if (activeMembers.length === 0) continue;
    agentTools.add(spec.name);
    const hasWidget =
      Boolean(spec.widgetAccessible) ||
      Boolean(spec.extraMeta?.["openai/widgetAccessible"]) ||
      Boolean(spec.extraMeta?.["openai/outputTemplate"]);
    const outputSchema = spec.imageResult
      ? undefined
      : hasWidget
        ? outputSchemas.widget
        : outputSchemas.compactObject;
    register(
      spec.name,
      {
        title: spec.title,
        description: spec.description,
        inputSchema: spec.schema,
        ...(outputSchema ? { outputSchema } : {}),
        annotations: { ...spec.annotations, title: spec.title },
        _meta: {
          ...meta,
          ...(spec.extraMeta ?? {}),
          ...(spec.widgetAccessible ? { "openai/widgetAccessible": true } : {}),
        },
      } as never,
      (async (args: Record<string, unknown>, context: unknown) => {
        const routed = spec.route(args);
        const member = members.get(routed.target);
        if (!member) {
          return fail(
            new ToolInputError(
              "INVALID_TOOL_INPUT",
              `Unsupported operation ${routed.target} for ${spec.name}`,
            ),
          );
        }
        const parsed = await member.schema.safeParseAsync(routed.input);
        if (!parsed.success) {
          return fail(
            new ToolInputError("INVALID_TOOL_INPUT", parsed.error.message),
          );
        }
        return (await member.handler(parsed.data, context)) as ReturnType<
          typeof ok
        >;
      }) as never,
    );
  }
}
