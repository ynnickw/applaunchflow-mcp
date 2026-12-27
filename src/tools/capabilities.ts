import {groups} from "../compact-catalog.js";
import { CREATIVE_FLOW } from "./creative-flow.js";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { billingUrl, exportHandoff } from "./limit-recovery.js";
import { fail, ok } from "./utils.js";

type Area = {
  id: string;
  label: string;
  tools: string[];
  notes: string[];
  editor?: string;
  dashboardOnly?: string[];
};

const AREAS: Area[] = [
 {id:"sessions",label:"Design revisions",tools:["open_design","inspect_design","edit_design","preview_design","review_design","save_design"],notes:["Open one target. Edit in batches, review the returned image and save the chosen revision. Revisions expire after 24 hours. Exports and publication remain separate."]},
  {
    id: "stores",
    label: "Store management",
    tools: ["inspect_store", "prepare_store_change", "apply_store_change"],
    notes: ["Connect and link in the dashboard. Reauthorize MCP for stores:read and stores:write. Inspect supported actions, builds, versions and languages first. Upload signed builds, manage drafts, submit versions and control rollouts with the same tools on both stores. Play requires an explicit fraction, with 1 for full rollout. Never automate the browser. Preview and confirm each publication, review reply, Apple custom page, asset placement or A/B test change. Poll jobs after publishing."],
    dashboardOnly: ["Store account authorization and linking", "Use Play Console for custom listings and experiments and App Store Connect for experiment results."],
  },
  {
    id: "projects",
    label: "Projects and variants",
    tools: [
      "list_projects",
      "browse_projects",
      "get_project",
      "create_project",
      "delete_project",
      "list_variants",
      "create_variant",
      "duplicate_variant",
      "rename_variant",
      "set_active_variant",
      "delete_variant",
    ],
    notes: [
      "Start with get_project. Use the app brief, font families, linked stores, source counts and missing items as context. Use hasContent to distinguish an empty variant. Inspect store jobs for recent publication status. Legacy ready flags cannot establish it.",
      "projectId and generationId are the same project id. Each editor has independent variant IDs. Use list_variants for screenshots, socialGraphics, promoVideo, asoCopy, appIcon or website. Rename without switching the active selection.",
      "create_variant makes an EMPTY variant; AI generation tools create their own variants.",
    ],
    editor: "/app/{project}",
    dashboardOnly: [
      "Project settings (name, category, fonts, linked store app)",
    ],
  },
  {
    id: "assets",
    label: "Uploads and assets",
    tools: [
      "upload_screenshots",
      "upload_asset",
      "list_source_screenshots",
      "list_assets",
      "browse_assets",
      "list_illustrations",
      "list_fonts",
      "search_stock_photos",
      "import_stock_photo",
      "view_screenshot",
      "replace_asset",
      "delete_assets",
      "list_asset_folders",
      "create_asset_folder",
      "rename_asset_folder",
      "delete_asset_folder",
      "move_assets",
      "set_asset_folder_locale",
    ],
    notes: [
      "Inspect list_assets and list_asset_folders before uploading. Follow nextOffset when truncated. Match platform, device and locale. Use list_fonts for exact family names and list_video_recordings for motion sources.",
      "Uploads store files only. Edit a design to apply them. Replacing an existing asset can affect designs that reference it.",
    ],
    editor: "/app/{project}?section=assets",
  },
  {
    id: "screenshots",
    label: "App Store / Google Play screenshots",
    tools: [
      "get_editing_reference",
      "get_editor_options",
      "browse_editor_catalog",
      "preview_editor_catalog",
      "search_screenshot_inspiration",
      "get_screenshot_inspiration",
      "get_design_profile",
      "save_design_profile",
      "get_project_artwork",
      "review_screenshot_design", "screenshot_draft", "compare_screenshot_designs", "suggest_magnifier", "fit_device", "fit_headline",
      "list_source_screenshots",
      "compose_screenshot_layout",
      "prepare_screenshot_styles",
      "browse_templates",
      "apply_screenshot_style",
      "get_layout",
      "transform_layout",
      "save_layout",
      "preview_screenshot_set",
      "preview_layout",
      "apply_locale_screenshots",
      "sync_layout",
      "translate_layouts",
      "list_translations",
      "view_review_snapshot",
      "list_export_formats",
      "render_screenshots",
      "list_release_renders",
      "get_release_render",
      "cancel_release_render",
    ],
    notes: [
      CREATIVE_FLOW,
      "Call browse_editor_catalog / preview_editor_catalog to see available 3D angles, 100 calibrated handheld poses (200 with -mirrored), Widescreen TV, 182 vector design elements, 31 curated illustration elements, 6 social proof modes, standalone UI spotlights, and artwork effects.",
      "Use compose_screenshot_layout with {} for dashboard templates and gallery directions on iOS or Android phone, tablet or desktop. Pass templateId with sources, direction with panels, or layout with unsaved transform operations. Use matching captures. Bind dashboard artwork via list_illustrations (sharedPath or project path) or browse_editor_catalog (annotationId or curatedElementId). Inspect the returned Layout with preview_layout on its device and platform.",
      "Prefer preview_screenshot_set for a stitched JPEG of a saved variant or unsaved draft. Resume pending jobs with projectId and previewId only. preview_layout uses the same server renderer. For stock panoramas use search_stock_photos (landscape), import_stock_photo and panoramaBackground with current screen IDs. For a private browser link use preview_layout with browserPreview:true. Open previewUrl privately once within five minutes.",
      "Use list_translations, then get_layout with the exact language and variant. Without a language it only lists translations. Read get_editing_reference for screenshots. Previewing does not grant an edit receipt.",
      "Use list_export_formats before render_screenshots. Recover existing API jobs with list_release_renders, then get_release_render. Cancel only an explicitly requested queued job.",
    ],
    editor: "/editor?projectId={project}",
    dashboardOnly: ["Undo history"],
  },
  {
    id: "socialGraphics",
    label: "Social graphics and store creatives",
    tools: [
      "get_editing_reference",
      "browse_editor_catalog",
      "preview_editor_catalog",
      "view_review_snapshot",
      "prepare_social_graphics_styles",
      "browse_social_templates",
      "apply_social_graphics_style",
      "get_graphics",
      "get_graphics_format",
      "preview_graphics",
      "save_graphics_format",
      "save_graphics",
      "transform_graphics",
      "update_graphics_settings",
      "translate_graphics",
      "list_graphics_translations",
      "render_graphics",
    ],
    notes: [
      "Use get_graphics for saved formats and languages. Use get_graphics_format for a specific size. A derived layout has not been saved. Read the same variant, format and language again after editing.",
      "For a single format use preview_graphics with review:true and pass review to view_review_snapshot. Read get_editing_reference (feature socialGraphics) before editing; inspect current state and edits via the client-side preview widget (view_review_snapshot) by default, using browserPreview:true instead if a browser is available without widgets. Use render_graphics mode 'preview' only if neither client preview works.",
    ],
    editor: "/graphics?projectId={project}",
  },
  {
    id: "promoVideo",
    label: "Promo videos",
    tools: [
      "get_editing_reference",
      "view_review_snapshot",
      "create_device_video",
      "list_video_recordings",
      "generate_promo_video_motion",
      "generate_promo_video",
      "browse_promo_concepts",
      "get_promo_video_generation",
      "apply_promo_video_candidate",
      "get_promo_video",
      "update_promo_video",
      "clear_promo_video",
      "export_promo_video",
      "get_promo_video_export",
      "translate_promo_video",
      "review_promo_video",
      "plan_promo_motion",
      "preview_promo_video",
    ],
    notes: [
      "Read get_editing_reference (feature promoVideo) before editing the config.",
      "Read get_promo_video for the selected language. Use plan_promo_motion for a proposal. Inspect review_promo_video or proposal frames with view_review_snapshot using the returned review. A proposal is unsaved. Verify the saved video after update_promo_video.",
      "Device-only videos and migrated mockups use the same Video variant and editor.",
    ],
    editor: "/promovideo?projectId={project}",
  },
  {
    id: "storeListing",
    label: "Store listing text (ASO copy)",
    tools: [
      "get_store_listing",
      "generate_store_listing",
      "update_store_listing",
      "translate_store_listing",
    ],
    notes: [
      "The variant type is asoCopy. Read get_store_listing before and after editing. Patch only requested fields. Use translate_store_listing for new languages. Listing keywords and tracked keyword ranks are separate.",
      "Use inspect_store before publishing saved variants.",
    ],
    editor: "/asocopy?projectId={project}",
  },
  {
    id: "websitePages",
    label: "Website Studio, publishing and audience",
    tools: ["get_website", "save_website_pages", "save_website_custom_page", "generate_website", "update_website", "translate_website", "manage_website_preview", "publish_website", "manage_website_campaigns","manage_website_visibility","manage_website_domain", "list_website_signups", "remove_website_signup"],
    notes: [
      "Read get_website with view options or assets before generating a new website. For existing sites inspect the website variant draft and pass updatedAt as expectedUpdatedAt. Draft changes stay private until published.",
      "Before publishing use view preflight with the slug. Confirm the address and exact site to replace. Only the project owner can use previews, publication, domains, search verification, smart links, Search Console and individual waitlist entries. Use manage_website_campaigns for redirect counts. Use manage_website_visibility for indexed pages, queries, sitemap submission or SEO suggestions. Connect Google in Website Studio. Check analytics and waitlist_count separately.",
    ],
    dashboardOnly:["DNS record changes at the domain registrar and ownership verification in Search Console happen outside AppLaunchFlow."],
    editor: "/website?projectId={project}",
  },
  {
    id: "keywords",
    label: "ASO: keywords, competitors and store impact",
    tools: ["get_aso_overview","analyze_app_fit","show_aso_view","list_keywords","update_keywords","get_keyword_history","research_keywords","get_keyword_shortlist","update_keyword_shortlist","get_competitors","update_competitors","research_apps","inspect_store_listing","revise_store_listing","get_aso_impact","get_keyword_alerts","update_keyword_alerts","update_aso_group"],
    notes: ["Read get_aso_overview first for the cached app analysis, access, setup or groups. Use list_keywords for tracked movers and research_keywords for quick wins, protected ranks, gaps, relevance and market comparison. Inspect store listings before proposing a revision. New analysis consumes quota. Ask before starting it or changing saved data.", "These tools return data without a widget. show_aso_view draws one card: the keywords you picked, one keyword, a listing draft or the effect of a release. Use it once, for the result the user should see."],
    editor: "/intelligence?projectId={project}",
    dashboardOnly: ["Store linking, credential setup, performance imports and CSV download"],
  },
  {
    id: "account",
    label: "Plan and usage",
    tools: ["get_plan_usage", "get_capabilities"],
    notes: ["Before exporting check get_plan_usage. If ineligible or short of allowance, link the saved design and ask the user to choose Export in the dashboard. Never recreate it locally to bypass limits."],
  },
];

const NOT_AVAILABLE: Array<{ feature: string; what: string; route: string }> = [
  {
    feature: "Project settings",
    what: "Change project details, brand settings and linked store apps.",
    route: "/app/{project}?section=settings",
  },
  {
    feature: "Store connections",
    what: "Connecting App Store Connect / Google Play credentials.",
    route: "/app/{project}?section=connections",
  },
  {
    feature: "App icon (Icon Composer)",
    what: "Generating and editing icon artwork. Variant management is available through MCP.",
    route: "/icon-composer?projectId={project}",
  },
  {
    feature: "Export history",
    what: "Dashboard export history is in each editor’s Export dialog. For screenshot API jobs, use list_release_renders.",
    route: "/promovideo?projectId={project}",
  },
  {
    feature: "Collaborators",
    what: "Inviting members and managing project access.",
    route: "/app/{project}?section=collaborators",
  },
  {
    feature: "Developer API keys",
    what: "Creating and revoking API keys.",
    route: "/app/{project}?section=developer-api",
  },
  {
    feature: "Billing and plans",
    what: "Upgrading, payment methods and invoices (account menu).",
    route: "/",
  },
];

function link(baseUrl: string, route: string, projectId?: string) {
  if (route.includes("{project}") && !projectId) return undefined;
  return new URL(
    route.replaceAll("{project}", encodeURIComponent(projectId ?? "")),
    baseUrl,
  ).href;
}

export function buildCapabilities(
  baseUrl: string,
  projectId: string | undefined,
  availableTools: ReadonlySet<string>,
) {
  return {
    previewWorkflow: {
      saved: "preview_screenshot_set",
      ...(availableTools.has("open_design") ? {
        privateEdit: ["open_design", "edit_design", "preview_design"],
        comparison: "Pass the earlier revision first and the new revision in compare. Save only with approval.",
        olderClients: "If session tools are missing, use screenshot_draft with preview_screenshot_set or compare_screenshot_designs."
      } : {}),
      display: "Inspect the returned JPEG. If the gallery is hidden, use preview_layout when available. Never fabricate an image URL."
    },
    areas: AREAS.map((area) => {
      const editorUrl = area.editor
        ? link(baseUrl, area.editor, projectId)
        : undefined;
      return {
        id: area.id,
        label: area.label,
        tools: [...new Set(area.tools.map(tool=>availableTools.has(tool)?tool:Object.keys(groups).find(g=>availableTools.has(g)&&groups[g].includes(tool))).filter(tool=>tool!==undefined))],
        notes: area.notes,
        ...(editorUrl ? { editorUrl } : {}),
        ...(area.dashboardOnly ? { dashboardOnly: area.dashboardOnly } : {}),
      };
    }),
    notAvailableViaMcp: NOT_AVAILABLE.map((entry) => ({
      feature: entry.feature,
      what: entry.what,
      dashboardUrl:
        link(baseUrl, entry.route, projectId) ?? new URL("/", baseUrl).href,
    })),
    guidance: [
      "Check the host tool list and argument schemas before acting. If a named tool or field is missing, refresh the connector’s tool list in the host and check again. Managed catalogs may require approval. Use the dashboard link when refresh is unavailable. Only claim a visual review when you have inspected the pixels.",
      "If a request needs something listed in notAvailableViaMcp, say so and give the dashboardUrl instead of attempting it with other tools.",
      projectId
        ? "URLs are for this project."
        : "Pass projectId to get project-specific dashboard URLs.",
    ],
  };
}

export function registerCapabilityTools(
  server: McpServer,
  client: AppLaunchFlowClient,
  agentTools: ReadonlySet<string>,
  serverVersion: string,
): void {
  server.registerTool(
    "get_capabilities",
    {
      title: "Get Capabilities",
      description:
        "Returns server version, agent-facing tools, feature workflows, dashboard/editor links and features available only in the dashboard. An optional project ID supplies project-specific links. Read-only.",
      inputSchema: z.object({
        projectId: z.string().uuid().optional(),
      }),
    },
    async ({ projectId }) => {
      try {
        return ok(
          {
            serverVersion,
            ...buildCapabilities(client.credentials.baseUrl, projectId, agentTools),
          },
          "AppLaunchFlow MCP capabilities",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "get_plan_usage",
    {
      title: "Get Plan Usage",
      description:
        "Returns apiExports.eligible for the next API export, dashboard guidance when unavailable, monthly export usage/limit/reset information and, with a project ID, its keyword and competitor limits. Includes a plan-management URL. Does not change the plan or purchase credits.",
      inputSchema: z.object({
        projectId: z.string().uuid().optional(),
      }),
    },
    async ({ projectId }) => {
      try {
        const [apiExports, keywords, competitors] = await Promise.all([
          client.getApiUsage(),
          projectId
            ? client.listKeywords({ projectId }).catch(() => null)
            : Promise.resolve(null),
          projectId
            ? client.listKeywordCompetitors({ projectId }).catch(() => null)
            : Promise.resolve(null),
        ]);
        const eligible = apiExports.pro &&
          (apiExports.unlimited || (apiExports.remaining ?? 0) > 0);
        const handoff = eligible ? undefined : exportHandoff(
          client.credentials.baseUrl,
          apiExports.pro ? "quota" : "plan",
          projectId ? { projectId } : undefined,
        );
        const trackedKeywords = Array.isArray(keywords?.trackedKeywords)
          ? keywords.trackedKeywords.length
          : undefined;
        return ok(
          {
            apiExports: {
              ...apiExports,
              limit: apiExports.unlimited ? null : apiExports.limit,
              meteredUsed: apiExports.used,
              used:
                apiExports.periodExports ??
                (apiExports.unlimited ? null : apiExports.used),
              eligible,
              remaining: apiExports.pro ? apiExports.remaining : 0,
              dashboardUrl: handoff?.dashboardUrl,
              note: handoff?.guidance ?? (apiExports.unlimited
                ? "API exports are unlimited."
                : "Each accepted API export consumes one monthly export."),
            },
            publishing: {
              consumesApiExport: false,
              note: "Store publishing requires a publishing subscription and store access. Provider quotas apply.",
            },
            translations: {
              note: "Translation allowances are checked separately when requested. Remaining allowance is not reported here.",
            },
            ...(keywords
              ? {
                  keywords: {
                    limit: keywords.limit === -1 ? "unlimited" : keywords.limit,
                    trackedRows: trackedKeywords,
                    note: "Each keyword × country counts once.",
                  },
                }
              : {}),
            ...(competitors
              ? {
                  competitors: {
                    limit:
                      competitors.limit === -1
                        ? "unlimited"
                        : competitors.limit,
                    current: Array.isArray(competitors.competitors)
                      ? competitors.competitors.length
                      : undefined,
                    storeProvider: competitors.storeProvider,
                  },
                }
              : {}),
            upgradeUrl: billingUrl(client.credentials.baseUrl),
          },
          "Fetched plan usage",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
}
