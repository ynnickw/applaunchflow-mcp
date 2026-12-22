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
 {id:"sessions",label:"Design revisions",tools:["open_design","inspect_design","edit_design","preview_design","review_design","save_design"],notes:["One workflow for screenshots, social graphics and video. Open one target, edit in batches, look at each returned image and save the chosen revision. Every element and property is editable, and a design can start blank, from a template, a gallery composition, a layout or another draft. Revisions expire after 24 hours. Exports and publication remain separate."]},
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
      "manage_variant",
    ],
    notes: [
      "Start with get_project. Use the app brief, font families, linked stores, source counts and missing items as context. Use hasContent to distinguish an empty variant. Inspect store jobs for recent publication status. Legacy ready flags cannot establish it.",
      "projectId and generationId are the same project id. Each editor has independent variant IDs. Use list_variants for screenshots, socialGraphics, promoVideo, asoCopy, appIcon or website. Rename without switching the active selection.",
      "manage_variant action create makes an EMPTY variant, which open_design opens as a blank canvas; AI generation tools create their own variants.",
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
      "list_media",
      "browse_assets",
      "search_stock_photos",
      "import_stock_photo",
      "view_screenshot",
      "replace_asset",
      "delete_assets",
      "manage_asset_folder",
    ],
    notes: [
      "Inspect list_media (kinds assets and folders) before uploading. Follow nextOffset when truncated. Match platform, device and locale. Kind fonts has the exact family names and kind recordings the motion sources.",
      "Uploads store files only. Edit a design to apply them. Replacing an existing asset can affect designs that reference it.",
    ],
    editor: "/app/{project}?section=assets",
  },
  {
    id: "screenshots",
    label: "App Store / Google Play screenshots",
    tools: [
      "get_layout",
      "open_design",
      "edit_design",
      "preview_design",
      "save_design",
      "editor_catalog",
      "get_editing_reference",
      "measure_design",
      "screenshot_inspiration",
      "get_design_profile",
      "save_design_profile",
      "generate_illustration",
      "get_project_artwork",
      "find_social_proof",
      "list_media",
      "compose_screenshot_layout",
      "prepare_screenshot_styles",
      "browse_templates",
      "apply_screenshot_style",
      "preview_screenshot_set",
      "sync_design",
      "translate_content",
      "list_translations",
      "view_review_snapshot",
      "list_export_formats",
      "render_screenshots",
      "inspect_jobs",
      "cancel_release_render",
    ],
    notes: [
      CREATIVE_FLOW,
      "Call editor_catalog (mode browse or preview) to see available 3D angles, 100 calibrated handheld poses (200 with -mirrored), Widescreen TV, 182 vector design elements, 31 curated illustration elements, 9 social proof styles, standalone UI spotlights, and artwork effects.",
      "compose_screenshot_layout with {} lists dashboard templates and gallery directions for iOS or Android phone, tablet or desktop. Open one with open_design and source {composition: {templateId, sources}} using matching captures. Bind dashboard artwork via list_media kind illustrations (sharedPath or project path) or editor_catalog (annotationId or curatedElementId).",
      "edit_design and preview_design render the draft. preview_screenshot_set renders a saved variant. Resume pending previews with projectId and previewId only. For stock panoramas use search_stock_photos (landscape), import_stock_photo and update_layout with panoramaBackground.",
      "Use list_translations for the saved languages and open one with its exact language and variant.",
      "Use list_export_formats before render_screenshots. Recover existing API jobs with inspect_jobs. Cancel only an explicitly requested queued job.",
    ],
    editor: "/editor?projectId={project}",
    dashboardOnly: ["Undo history"],
  },
  {
    id: "socialGraphics",
    label: "Social graphics and store creatives",
    tools: [
      "get_graphics",
      "open_design",
      "edit_design",
      "preview_design",
      "save_design",
      "editor_catalog",
      "get_editing_reference",
      "prepare_social_graphics_styles",
      "browse_social_templates",
      "apply_social_graphics_style",
      "generate_illustration",
      "sync_design",
      "translate_content",
      "list_translations",
      "render_graphics",
    ],
    notes: [
      "Open one format at a time with open_design kind graphics. A format that was never saved opens derived from the primary one, or empty with source blank. browse_social_templates lists the formats.",
      "sync_design rebuilds the other formats from a saved one and changes the template, primary format or platform. render_graphics mode export returns the files.",
    ],
    editor: "/graphics?projectId={project}",
  },
  {
    id: "promoVideo",
    label: "Promo videos",
    tools: [
      "get_promo_video",
      "open_design",
      "edit_design",
      "save_design",
      "get_editing_reference",
      "list_media",
      "create_device_video",
      "generate_promo_video_motion",
      "generate_promo_video",
      "apply_promo_video_candidate",
      "clear_promo_video",
      "review_promo_video",
      "preview_promo_video",
      "view_review_snapshot",
      "translate_content",
      "export_promo_video",
      "inspect_jobs",
    ],
    notes: [
      "Open a video with open_design kind video and change scenes, theme and video settings with edit_design. get_editing_reference (feature promoVideo) documents every field.",
      "Stills need a saved video. Save, then look at it with review_promo_video and view_review_snapshot, or preview_promo_video without widget support, and continue with the session save_design returned. review_promo_video mode plan_motion previews a motion proposal without saving.",
      "Device-only videos and migrated mockups use the same Video variant and editor.",
    ],
    editor: "/promovideo?projectId={project}",
  },
  {
    id: "storeListing",
    label: "Store listing text (ASO copy)",
    tools: [
      "get_store_listing",
      "manage_store_listing",
      "translate_content",
    ],
    notes: [
      "The variant type is asoCopy. Read get_store_listing before and after editing. Patch only requested fields. Use translate_content target store_listing for new languages. Listing keywords and tracked keyword ranks are separate.",
      "Use inspect_store before publishing saved variants.",
    ],
    editor: "/asocopy?projectId={project}",
  },
  {
    id: "websitePages",
    label: "Website pages, links and SEO",
    tools: ["get_website", "save_website"],
    notes: [
      "The variant type is website. Read get_website before edits. Carry updatedAt into expectedUpdatedAt and re-read the saved draft after changes. Empty strings clear fields.",
      "Works on a website already created in the dashboard and never publishes. Tell the user to reload the studio if it is open.",
    ],
    editor: "/website?projectId={project}",
  },
  {
    id: "keywords",
    label: "Keyword tracking",
    tools: [
      "inspect_keywords",
      "manage_keywords",
    ],
    notes: [
      "Resolve the linked store app with get_project. Read inspect_keywords (views tracked and competitors). Suggestions do not enable tracking. Confirm changes by country and tracked ID. Ranking history does not edit listing copy.",
    ],
    editor: "/app/{project}?section=keywords",
    dashboardOnly: [
      "Linking or changing the project's store app",
      "Keyword alerts, competitor gap analysis, CSV export",
    ],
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
    feature: "Website builder",
    what: "The app's landing website design, domains and publishing. Legal pages, links, SEO and custom Markdown pages are available through MCP.",
    route: "/website?projectId={project}",
  },
  {
    feature: "Export history",
    what: "Dashboard export history is in each editor’s Export dialog. For screenshot API jobs, use inspect_jobs.",
    route: "/promovideo?projectId={project}",
  },
  {
    feature: "Collaborators",
    what: "Inviting members and managing project access.",
    route: "/app/{project}?section=collaborators",
  },
  {
    feature: "QR codes",
    what: "Store QR codes for the app.",
    route: "/app/{project}?section=qr",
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
  const authoring = availableTools.has("open_design");
  return {
    previewWorkflow: {
      saved: "preview_screenshot_set",
      ...(authoring ? {
        privateEdit: ["open_design", "edit_design", "preview_design"],
        comparison: "Pass the earlier revision first and the new revision in compare. Ask before replacing saved work.",
      } : {}),
      display: "Inspect the returned JPEG. Never fabricate an image URL."
    },
    areas: AREAS.map((area) => {
      const editorUrl = area.editor
        ? link(baseUrl, area.editor, projectId)
        : undefined;
      return {
        id: area.id,
        label: area.label,
        tools: area.tools.filter((tool) => availableTools.has(tool)),
        ...(authoring ? { notes: area.notes } : {}),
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
