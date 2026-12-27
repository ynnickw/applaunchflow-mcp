import { z } from "zod";
import type { McpServer, ToolAnnotations } from "@modelcontextprotocol/server";
import { ok, fail } from "./tools/utils.js";
import { ToolInputError } from "./telemetry.js";
import { compactJsonSchema } from "./tool-metadata.js";

export const groups: Record<string, string[]> = {
  asset_catalog: [
    "list_source_screenshots",
    "list_assets",
    "list_asset_folders",
    "list_fonts",
    "list_illustrations",
    "list_video_recordings",
    "view_screenshot",
  ],
  editor_catalog: [
    "browse_editor_catalog",
    "preview_editor_catalog",
    "get_editor_options",
    "compose_screenshot_layout",
    "list_export_formats",
    "get_editing_reference",
  ],
  measure_design: ["fit_device", "fit_headline", "suggest_magnifier"],
  inspect_jobs: [
    "list_release_renders",
    "get_release_render",
    "get_promo_video_generation",
    "get_promo_video_export",
  ],
  read_design: [
    "get_layout",
    "get_graphics",
    "get_graphics_format",
    "get_promo_video",
    "list_graphics_translations",
    "list_translations",
    "get_design_profile",
    "list_variants",
    "get_website",
    "get_store_listing",
    "review_screenshot_design",
  ],
  keyword_research: [
    "list_keywords",
    "get_keyword_history",
    "get_keyword_shortlist",
    "get_competitors",
    "research_apps",
    "inspect_store_listing",
    "get_aso_impact",
    "get_aso_overview",
    "get_keyword_alerts",
  ],
  edit_keywords: [
    "update_keywords",
    "update_keyword_shortlist",
    "update_competitors",
    "update_keyword_alerts",
    "update_aso_group",
  ],
  find_inspiration: [
    "search_screenshot_inspiration",
    "get_screenshot_inspiration",
    "search_stock_photos",
  ],
  manage_asset_folder: [
    "rename_asset_folder",
    "delete_asset_folder",
    "move_assets",
    "set_asset_folder_locale",
  ],
  edit_graphics: [
    "save_graphics",
    "save_graphics_format",
    "transform_graphics",
    "update_graphics_settings",
  ],
  localize_design: [
    "translate_layouts",
    "apply_locale_screenshots",
    "sync_layout",
    "translate_graphics",
    "translate_promo_video",
  ],
  edit_listing: [
    "update_store_listing",
    "generate_store_listing",
    "translate_store_listing",
  ],
  edit_website: ["save_website_pages", "save_website_custom_page", "update_website", "translate_website"],
  manage_website: ["manage_website_preview", "publish_website", "manage_website_campaigns","manage_website_visibility","manage_website_domain"],
  start_variant: ["create_variant", "duplicate_variant", "generate_website"],
  edit_layout_direct: ["save_layout", "transform_layout"],
};
const route = new Map(
  Object.entries(groups).flatMap(([group, tools]) =>
    tools.map((tool) => [tool, group] as const),
  ),
);
export function compactInstructions(text: string) {
  return (
    "Compact catalog. For grouped tools, action is the original operation name and input contains its arguments. Request describe:true for the exact schema. Only the action names listed for each group are supported.\n" +
    text.replace(/\b[a-z][a-z_]+\b/g, (n) =>
      route.has(n) ? route.get(n) + "(" + n + ")" : n,
    )
  );
}
type Handler = (input: unknown, context: unknown) => Promise<unknown>;
export type Member = {
  schema: z.ZodType;
  handler: Handler;
  description: string;
  annotations: ToolAnnotations;
};
export function compactCatalog(
  register: McpServer["registerTool"],
  tools: Set<string>,
  members: Map<string, Member>,
  metadataFor: (action: string) => Record<string, unknown>,
) {
  for (const [name, actions] of Object.entries(groups)) {
    const first = members.get(actions[0])!;
    if (
      !first ||
      actions.some(
        (a) =>
          !members.has(a) ||
          JSON.stringify(members.get(a)!.annotations) !==
            JSON.stringify(first.annotations),
      )
    )
      throw new Error("Incompatible compact group " + name);
    const meta = metadataFor(actions[0]);
    const title = name.replaceAll("_", " ");
    const schema = z.strictObject({
      action: z.enum(actions),
      input: z.record(z.string(), z.unknown()).optional(),
      describe: z.boolean().optional(),
    });
    tools.add(name);
    register(
      name,
      {
        title,
        _meta: name==="read_design"?{...meta,"openai/widgetAccessible":true}:meta,
        description:
          "Select an action and supply its arguments in input. Set describe:true to inspect its schema without executing.",
        annotations: { ...first.annotations, title },
        inputSchema: schema,
      },
      async (args, context) => {
        const member = members.get(args.action)!;
        if (args.describe)
          return ok({
            description: member.description,
            inputSchema: compactJsonSchema(
              z.toJSONSchema(member.schema, {
                io: "input",
                unrepresentable: "any",
              }),
            ),
          });
        const input = await member.schema.safeParseAsync(args.input ?? {});
        if (!input.success)
          return fail(
            new ToolInputError("INVALID_TOOL_INPUT", input.error.message),
          );
        return (await member.handler(input.data, context)) as ReturnType<
          typeof ok
        >;
      },
    );
  }
}
export function grouped(name: string) {
  return route.has(name);
}
