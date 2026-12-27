import { marketLanguage } from "./intelligence-locale.js";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { ToolInputError } from "../telemetry.js";
import { intelligenceReport } from "./intelligence-report.js";
import { fail, ok } from "./utils.js";

const projectId = z.string().uuid();
const storeProvider = z.enum(["app_store", "google_play"]).optional();
const scope = z.enum(["keywords", "app_store", "google_play"]);
const country = z.string().regex(/^[A-Za-z]{2}$/);
const lang = z.string().min(2).max(16);
const base = "/api/v1/intelligence/";
export function registerIntelligenceWorkspace(
  server: McpServer,
  client: AppLaunchFlowClient,
  defaultLang: (country: string) => string,
) {
  server.registerTool(
    "get_aso_overview",
    {
      title: "Read ASO Overview",
      description:
        "Start here for ASO work. Views: 'insights' (cached app fit analysis for the published or prelaunch app), 'access' (enabled, disabled or unknown for this project), 'coverage' (countries by store, keyword slots left and competitor limits), 'visibility' (primary-market visibility and tracked count), 'setup' (starter keywords the app already ranks for) and 'groups' (saved keyword groups or competitor sets, by scope). Never starts an analysis. Insights and setup default to US.",
      inputSchema: z.object({
        projectId,
        view: z
          .enum([
            "insights",
            "access",
            "coverage",
            "visibility",
            "setup",
            "groups",
          ])
          .default("insights"),
        storeProvider,
        country: country.optional(),
        lang: lang.optional(),
        scope: scope.optional(),
        limit: z.number().int().min(1).max(200).default(25),
        offset: z.number().int().min(0).default(0),
      }),
    },
    async (args) => {
      try {
        const { projectId, view, storeProvider, offset, limit } = args;
        const get = (path: string, query: Record<string, string | undefined>) =>
          client.requestJson<Record<string, unknown>>(base + path, { query });
        if (view === "groups")
          return ok(
            await get("groups", { projectId, scope: args.scope ?? "keywords" }),
            "Saved groups",
          );
        if (view === "access")
          return ok(await get("access", { projectId }), "ASO access");
        if (view === "coverage") {
          const options = await client.requestJson<{
            coveredByStore: Record<string, string[]>;
            keywordLimit: number;
            keywordsUsed: number;
            competitorLimit: number;
          }>(base + "setup/options", { query: { projectId } });
          const {
            coveredByStore,
            keywordLimit,
            keywordsUsed,
            competitorLimit,
          } = options;
          return ok(
            {
              coveredByStore,
              keywordLimit: keywordLimit < 0 ? "unlimited" : keywordLimit,
              keywordSlotsLeft:
                keywordLimit < 0
                  ? "unlimited"
                  : Math.max(0, keywordLimit - keywordsUsed),
              competitorLimit:
                competitorLimit < 0 ? "unlimited" : competitorLimit,
            },
            "Countries covered by store and tracking limits. Keyword slots are shared across the owner's projects.",
          );
        }
        if (view === "visibility")
          return ok(
            await get("keywords/count", { projectId }),
            "Project visibility and tracked count",
          );
        const cc = args.country?.toLowerCase() ?? "us";
        const market = {
          projectId,
          storeProvider,
          country: cc,
          lang: args.lang ? marketLanguage(args.lang, cc) : defaultLang(cc),
        };
        return intelligenceReport(
          view,
          await get(view === "insights" ? "app-insights" : "setup", market),
          { ...market, limit, offset },
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.registerTool(
    "analyze_app_fit",
    {
      title: "Analyze App Fit",
      description:
        "Use only after approval. Starts a quota-limited background analysis for a published app or prelaunch listing. Check cached insights for progress and results. Set refresh only for an explicitly requested rerun. Respect canRefreshAt.",
      inputSchema: z.strictObject({
        projectId,
        storeProvider,
        country,
        lang: lang.optional(),
        refresh: z.boolean().optional(),
      }),
    },
    async (args) => {
      try {
        return ok(
          await client.requestJson(base + "app-insights", {
            method: "POST",
            body: {
              ...args,
              country: args.country.toLowerCase(),
              lang: args.lang
                ? marketLanguage(args.lang, args.country)
                : defaultLang(args.country),
            },
          }),
          "App analysis status",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.registerTool(
    "update_aso_group",
    {
      title: "Update Saved Groups",
      description:
        "Owner only. Create a saved set of up to 500 keyword phrases or 50 tracked competitor IDs for one store. Delete by exact group ID from saved groups. Does not change tracking.",
      inputSchema: z.strictObject({
        projectId,
        scope,
        action: z.enum(["create", "delete"]),
        id: z.string().uuid().optional(),
        name: z.string().trim().min(1).max(60).optional(),
        members: z
          .array(z.string().trim().min(1).max(400))
          .min(1)
          .max(500)
          .optional(),
      }),
    },
    async (args) => {
      try {
        const { action, id, name, members, scope } = args;
        if (
          action === "delete"
            ? !id || name || members
            : !name ||
              !members ||
              id ||
              (scope !== "keywords" && members.length > 50)
        )
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Use id alone for delete. Create requires name and members (max 50 competitor IDs).",
          );
        return ok(
          await client.requestJson(base + "groups", {
            method: "POST",
            body: args,
          }),
          "Saved group result",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
}
