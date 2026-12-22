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
  aliasedProjectId?: "required" | "optional";
}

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

interface ConsolidatedSpec {
  name: string;
  title: string;
  description: string;
  annotations: ToolAnnotations;
  widgetAccessible?: boolean;
  extraMeta?: Record<string, unknown>;
  imageResult?: boolean;
  selector: string;
  defaultOption?: string;
  options: Record<string, string>;
  notes?: Record<string, string>;
}

export const CONSOLIDATED_SPECS: readonly ConsolidatedSpec[] = [
  {
    name: "list_media",
    title: "List Project Media and Assets",
    description: "Browse the media and fonts a design can use.",
    annotations: READ_ONLY,
    widgetAccessible: true,
    selector: "kind",
    options: {
      assets: "list_assets",
      source_screenshots: "list_source_screenshots",
      folders: "list_asset_folders",
      illustrations: "list_illustrations",
      fonts: "list_fonts",
      recordings: "list_video_recordings",
    },
  },
  {
    name: "manage_asset_folder",
    title: "Manage Asset Folders",
    description:
      "Organize project assets in folders. Storage paths and saved designs stay unchanged.",
    annotations: WRITE_DESTRUCTIVE,
    selector: "action",
    options: {
      create: "create_asset_folder",
      rename: "rename_asset_folder",
      delete: "delete_asset_folder",
      set_locale: "set_asset_folder_locale",
      move: "move_assets",
    },
  },
  {
    name: "editor_catalog",
    title: "Inspect Editor Catalog and Options",
    description:
      "Find what a design can contain and how to edit it: devices, poses, vector elements, artwork and the exact fields of each element type.",
    annotations: READ_ONLY,
    imageResult: true,
    selector: "mode",
    notes: {
      browse:
        "Lists 3D devices and pose recipes, calibrated handheld poses, TV, vector elements, curated illustrations, social proof, spotlights, artwork effects and background settings with their ids.",
      preview:
        "Returns a labeled contact sheet image, or one exact handheld pose (including -mirrored), so you can look before choosing an id.",
      options:
        "Lists every property of one element type with units, ranges, dependencies, presets and a ready edit operation.",
    },
    options: {
      browse: "browse_editor_catalog",
      preview: "preview_editor_catalog",
      options: "get_editor_options",
    },
  },
  {
    name: "measure_design",
    title: "Measure Device, Headline, and Magnifier Fit",
    description:
      "Calculate placement before an edit. Design edits can also fit devices and headlines themselves with fit_device, fit_text and set_headline.",
    annotations: READ_ONLY,
    selector: "kind",
    options: {
      fit_device: "fit_device",
      fit_headline: "fit_headline",
      suggest_magnifier: "suggest_magnifier",
    },
  },
  {
    name: "screenshot_inspiration",
    title: "Search and Inspect Screenshot Inspiration",
    description: "Study real App Store screenshot sets for ideas.",
    annotations: { ...READ_ONLY, openWorldHint: true },
    selector: "mode",
    notes: {
      search:
        "Searches 341 real App Store screenshot sets and returns a labeled contact sheet, one image per app in store order, with style notes, the closest AppLaunchFlow template and three startingTemplates. Write the query in English. For a specific reference use similarTo. matchedScreen is zero-based.",
      get:
        "Returns one app's full screenshot sequence as images with its design notes and similar apps.",
    },
    options: {
      search: "search_screenshot_inspiration",
      get: "get_screenshot_inspiration",
    },
  },
  {
    name: "sync_design",
    title: "Sync or Reset Saved Designs Across Languages and Formats",
    description:
      "Carry one saved design over to its other languages, screenshots, platforms or graphics formats. Writes saved designs directly.",
    annotations: WRITE_DESTRUCTIVE,
    selector: "action",
    options: {
      sync_layout: "sync_layout",
      apply_locale_screenshots: "apply_locale_screenshots",
      update_graphics_settings: "update_graphics_settings",
      sync_graphics_formats: "transform_graphics",
      reset_format: "reset_layout_format",
    },
  },
  {
    name: "review_promo_video",
    title: "Review Promo Video or Plan Motion",
    description:
      "Look at a saved promo video, or preview a motion proposal for it. Needs a client that shows widgets. Without one, render a still instead.",
    annotations: READ_ONLY,
    extraMeta: {
      ...pickerToolMeta(PROMO_VIDEO_PICKER_URI),
      "openai/widgetAccessible": true,
    },
    selector: "mode",
    defaultOption: "review",
    notes: {
      review:
        "Shows one frame, up to six frames, a scene overview or a transition strip of the saved video and stores a private temporary PNG for inspection.",
    },
    options: { review: "review_promo_video", plan_motion: "plan_promo_motion" },
  },
  {
    name: "manage_variant",
    title: "Manage Content Variants",
    description: "Create, copy, rename, activate or delete a variant.",
    annotations: WRITE_DESTRUCTIVE,
    selector: "action",
    notes: {
      create:
        "Creates an empty variant. It opens as a blank canvas. The first variant of a content type becomes active, later ones stay inactive. Counts against the per-type limit (2 on Free, 30 on Unlimited or an active Launch Pass).",
      duplicate:
        "Copies a variant's saved content and translations into a new inactive variant. Counts against the same limit.",
    },
    options: {
      create: "create_variant",
      duplicate: "duplicate_variant",
      rename: "rename_variant",
      set_active: "set_active_variant",
      delete: "delete_variant",
    },
  },
  {
    name: "list_translations",
    title: "List Translations",
    description: "List the saved languages of a variant and their sync state.",
    annotations: READ_ONLY,
    widgetAccessible: true,
    selector: "target",
    defaultOption: "screenshots",
    options: {
      screenshots: "list_translations",
      graphics: "list_graphics_translations",
    },
  },
  {
    name: "translate_content",
    title: "Translate Project Content",
    description:
      "Translate saved content into other languages with AI and keep its design. Uses the plan's translation allowance.",
    annotations: WRITE_DESTRUCTIVE,
    selector: "target",
    options: {
      screenshots: "translate_layouts",
      graphics: "translate_graphics",
      video: "translate_promo_video",
      store_listing: "translate_store_listing",
    },
  },
  {
    name: "inspect_jobs",
    title: "Inspect Render and Video Jobs",
    description: "Check background renders, video generations and exports.",
    annotations: READ_ONLY,
    selector: "kind",
    options: {
      list_renders: "list_release_renders",
      render: "get_release_render",
      promo_generation: "get_promo_video_generation",
      promo_export: "get_promo_video_export",
    },
  },
  {
    name: "manage_store_listing",
    title: "Generate or Update Store Listing Text",
    description:
      "Write App Store and Google Play listing text in the project. Does not publish to the stores.",
    annotations: WRITE_DESTRUCTIVE,
    selector: "action",
    options: {
      generate: "generate_store_listing",
      update: "update_store_listing",
    },
  },
  {
    name: "inspect_keywords",
    title: "Inspect Tracked Keywords and Competitors",
    description: "Read App Store and Google Play keyword research.",
    annotations: READ_ONLY,
    selector: "view",
    options: {
      tracked: "list_keywords",
      competitors: "list_keyword_competitors",
      suggest_keywords: "suggest_keywords",
      suggest_competitors: "suggest_keyword_competitors",
      history: "get_keyword_history",
    },
  },
  {
    name: "manage_keywords",
    title: "Add or Remove Tracked Keywords and Competitors",
    description: "Change which keywords and competitor apps are tracked.",
    annotations: WRITE_DESTRUCTIVE,
    selector: "action",
    options: {
      add_keywords: "add_keywords",
      remove_keywords: "remove_keywords",
      add_competitors: "add_keyword_competitors",
      remove_competitors: "remove_keyword_competitors",
    },
  },
  {
    name: "save_website",
    title: "Save Website Pages or Custom Markdown Page",
    description: "Update the saved website draft.",
    annotations: WRITE_DESTRUCTIVE,
    selector: "mode",
    options: {
      pages: "save_website_pages",
      custom_page: "save_website_custom_page",
    },
  },
];

const MEMBER_TO_SPEC = new Map<string, ConsolidatedSpec>();
for (const spec of CONSOLIDATED_SPECS)
  for (const member of Object.values(spec.options))
    MEMBER_TO_SPEC.set(member, spec);

export const CONSOLIDATED_ANNOTATIONS: Record<string, ToolAnnotations> =
  Object.fromEntries(
    CONSOLIDATED_SPECS.map((spec) => [spec.name, spec.annotations]),
  );

export function isConsolidatedMember(name: string): boolean {
  return MEMBER_TO_SPEC.has(name);
}

interface MemberField {
  option: string;
  schema: z.ZodType;
  required: boolean;
  nullable: boolean;
  description?: string;
}

function unwrapField(option: string, field: z.ZodType): MemberField {
  let schema = field;
  let nullable = false;
  let description = schema.description;
  while (
    schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodDefault
  ) {
    if (schema instanceof z.ZodNullable) nullable = true;
    schema = schema.unwrap() as z.ZodType;
    description ??= schema.description;
  }
  return {
    option,
    schema,
    nullable,
    description,
    required: !field.safeParse(undefined).success,
  };
}

function fingerprint(schema: z.ZodType): string {
  return JSON.stringify(
    z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }),
    (key, value) => (key === "description" ? undefined : value),
  );
}

function mergeSchemas(schemas: z.ZodType[]): z.ZodType {
  const distinct = [
    ...new Map(schemas.map((schema) => [fingerprint(schema), schema])).values(),
  ];
  if (distinct.length === 1) return distinct[0]!;
  if (distinct.every((schema) => schema instanceof z.ZodEnum))
    return z.enum(
      [...new Set(distinct.flatMap((schema) => schema.options))].map(String),
    );
  if (distinct.every((schema) => schema instanceof z.ZodNumber)) {
    const low = Math.min(...distinct.map((schema) => schema.minValue ?? -Infinity));
    const high = Math.max(...distinct.map((schema) => schema.maxValue ?? Infinity));
    let merged = distinct.every((schema) => schema.isInt)
      ? z.number().int()
      : z.number();
    if (Number.isFinite(low)) merged = merged.min(low);
    if (Number.isFinite(high)) merged = merged.max(high);
    return merged;
  }
  const text = (schema: z.ZodType) => schema instanceof z.ZodString;
  if (
    distinct.some(text) &&
    distinct.every((schema) => text(schema) || schema instanceof z.ZodEnum)
  )
    return z.string();
  if (distinct.every((schema) => schema instanceof z.ZodArray))
    return z.array(
      mergeSchemas(distinct.map((schema) => schema.element as z.ZodType)),
    );
  return z.union(distinct as [z.ZodType, z.ZodType, ...z.ZodType[]]);
}

function mergeField(fields: MemberField[], optionCount: number): z.ZodType {
  let schema = mergeSchemas(fields.map((field) => field.schema));
  if (fields.some((field) => field.nullable)) schema = schema.nullable();
  if (fields.length < optionCount || !fields.every((field) => field.required))
    schema = schema.optional();
  const notes = new Map<string, string[]>();
  for (const { option, description } of fields)
    if (description)
      notes.set(description, [...(notes.get(description) ?? []), option]);
  if (!notes.size) return schema;
  return schema.describe(
    notes.size === 1
      ? [...notes.keys()][0]!
      : [...notes]
          .map(([note, options]) => `${options.join(", ")}: ${note}`)
          .join(" "),
  );
}

export interface DerivedTool {
  schema: z.ZodType;
  description: string;
  fields: Map<string, Map<string, MemberField>>;
}

function memberFields(spec: ConsolidatedSpec, option: string, member: CatalogMember) {
  if (!(member.schema instanceof z.ZodObject))
    throw new Error(`${spec.options[option]} needs an object input schema.`);
  const shape = member.schema.shape as Record<string, z.ZodType>;
  if (spec.selector in shape)
    throw new Error(
      `${spec.options[option]} already has a field named ${spec.selector}.`,
    );
  const fields = new Map<string, MemberField>();
  for (const [name, field] of Object.entries(shape)) {
    if (name === "generationId") continue;
    const unwrapped = unwrapField(option, field);
    if (name === "projectId" && member.aliasedProjectId) {
      unwrapped.required = member.aliasedProjectId === "required";
      unwrapped.description = undefined;
    }
    fields.set(name, unwrapped);
  }
  return fields;
}

export function deriveConsolidatedTool(
  spec: ConsolidatedSpec,
  members: Map<string, CatalogMember>,
): DerivedTool | undefined {
  const options = Object.keys(spec.options).filter((option) =>
    members.has(spec.options[option]!),
  );
  if (!options.length) return;
  const fields = new Map(
    options.map((option) => [
      option,
      memberFields(spec, option, members.get(spec.options[option]!)!),
    ]),
  );
  const names = new Set([...fields.values()].flatMap((own) => [...own.keys()]));
  const choice = z.enum(options);
  const shape: Record<string, z.ZodType> = {
    [spec.selector]: spec.defaultOption
      ? choice.default(spec.defaultOption)
      : choice,
  };
  for (const name of names)
    shape[name] = mergeField(
      [...fields.values()].flatMap((own) => own.get(name) ?? []),
      options.length,
    );
  const guide = options.map((option) => {
    const own = [...fields.get(option)!]
      .map(([name, field]) => (field.required ? `${name}*` : name))
      .join(", ");
    const note =
      spec.notes?.[option] ??
      members
        .get(spec.options[option]!)!
        .description.replace(/\s*Read-only\b[^.]*\./g, "")
        .trim();
    return `- ${option}: ${note}${own ? ` Fields: ${own}.` : ""}`;
  });
  return {
    schema: z.strictObject(shape),
    fields,
    description: `${spec.description} Choose ${spec.selector} (* = required):\n${guide.join("\n")}`,
  };
}

function checkFields(
  spec: ConsolidatedSpec,
  tool: DerivedTool,
  option: string,
  input: Record<string, unknown>,
) {
  const own = tool.fields.get(option)!;
  const foreign = Object.keys(input).filter((name) => !own.has(name));
  const missing = [...own]
    .filter(([name, field]) => field.required && input[name] === undefined)
    .map(([name]) => name);
  if (!foreign.length && !missing.length) return;
  const label = `${spec.name} with ${spec.selector} ${option}`;
  throw new ToolInputError(
    "INVALID_TOOL_INPUT",
    [
      missing.length ? `${label} needs ${missing.join(", ")}.` : "",
      foreign.length
        ? `${label} does not use ${foreign.join(", ")}. Its fields are ${[...own.keys()].join(", ")}.`
        : "",
    ]
      .filter(Boolean)
      .join(" "),
  );
}

const derivedTools = new Map<string, DerivedTool>();

export function registerConsolidatedCatalog(
  register: McpServer["registerTool"],
  agentTools: Set<string>,
  members: Map<string, CatalogMember>,
  meta: Record<string, unknown>,
  outputSchemas: { widget: unknown; compactObject: unknown },
) {
  for (const spec of CONSOLIDATED_SPECS) {
    const key = [
      spec.name,
      ...Object.values(spec.options).filter((name) => members.has(name)),
    ].join(" ");
    const tool = derivedTools.get(key) ?? deriveConsolidatedTool(spec, members);
    if (!tool) continue;
    derivedTools.set(key, tool);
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
        description: tool.description,
        inputSchema: tool.schema,
        ...(outputSchema ? { outputSchema } : {}),
        annotations: { ...spec.annotations, title: spec.title },
        _meta: {
          ...meta,
          ...(spec.extraMeta ?? {}),
          ...(spec.widgetAccessible ? { "openai/widgetAccessible": true } : {}),
        },
      } as never,
      (async (args: Record<string, unknown>, context: unknown) => {
        try {
          const { [spec.selector]: choice, ...rest } = args;
          const option = String(choice);
          const input = Object.fromEntries(
            Object.entries(rest).filter(([, value]) => value !== undefined),
          );
          if (!tool.fields.get(option)!.has("projectId")) delete input.projectId;
          checkFields(spec, tool, option, input);
          const member = members.get(spec.options[option]!)!;
          const parsed = await member.schema.safeParseAsync(input);
          if (!parsed.success)
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              z.prettifyError(parsed.error),
            );
          return (await member.handler(parsed.data, context)) as ReturnType<
            typeof ok
          >;
        } catch (error) {
          return fail(error);
        }
      }) as never,
    );
  }
}
