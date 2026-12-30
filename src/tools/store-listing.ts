import { creativeBriefSchema, listingLanguageSchema } from "../contracts/index.js";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { AppLaunchFlowApiError, type AppLaunchFlowClient } from "../client/api.js";
import { ToolInputError } from "../telemetry.js";
import { fail, ok, startProgressHeartbeat } from "./utils.js";
import { parseAppStoreId } from "./projects.js";
import { variantEditorUrl } from "./variants.js";

const LIMITS = {
  promotionalText: 170,
  shortDescriptionIos: 30,
  shortDescriptionAndroid: 80,
  fullDescription: 4000,
  keywords: 100,
  whatsNew: 4000,
  appName: 30,
};

const listingFields = z
  .object({
    promotionalText: z
      .string()
      .max(LIMITS.promotionalText)
      .optional()
      .describe("App Store promotional text, max 170 characters."),
    shortDescription: z
      .string()
      .max(LIMITS.shortDescriptionAndroid)
      .optional()
      .describe(
        "iOS subtitle (max 30 characters) or Google Play short description (max 80).",
      ),
    fullDescription: z
      .string()
      .max(LIMITS.fullDescription)
      .optional()
      .describe("Full description, max 4000 characters."),
    keywords: z
      .string()
      .max(LIMITS.keywords)
      .optional()
      .describe(
        "App Store keyword field: comma-separated, max 100 characters.",
      ),
    whatsNew: z
      .string()
      .max(LIMITS.whatsNew)
      .optional()
      .describe(
        "Release notes (App Store max 4000; Google Play max 500 per language).",
      ),
  })
  .strict();

const localizedFields = listingFields
  .extend({
    appName: z
      .string()
      .max(LIMITS.appName)
      .optional()
      .describe("Localized store name, max 30 characters."),
  })
  .strict();

type Copy = Record<string, any>;

export function mergeStoreListing(
  current: Copy,
  fields: Record<string, unknown> | undefined,
  translations: Record<string, Record<string, unknown>> | undefined,
): { asoCopy: Copy; confirmedWhatsNewLanguages: string[] } {
  const asoCopy: Copy = { ...current, ...(fields ?? {}) };
  const confirmedWhatsNewLanguages: string[] = [];
  if (translations && Object.keys(translations).length) {
    const existing: Record<string, Copy> = { ...(current.translations ?? {}) };
    for (const [language, patch] of Object.entries(translations)) {
      if (!existing[language]) {
        throw new ToolInputError(
          "INVALID_TOOL_INPUT",
          `No ${language} translation exists yet. Create it with translate_store_listing, then edit it.`,
        );
      }
      existing[language] = { ...existing[language], ...patch };
      if (typeof patch.whatsNew === "string")
        confirmedWhatsNewLanguages.push(language);
    }
    asoCopy.translations = existing;
  }
  return { asoCopy, confirmedWhatsNewLanguages };
}

function compactListing(result: Copy | null, languages: string[]) {
  if (!result?.asoCopy) return result;
  const {
    insights: _insights,
    translationSourceHashes: _hashes,
    translationFieldSourceHashes: _fieldHashes,
    translations,
    ...copy
  } = result.asoCopy as Copy;
  const available = Object.keys(translations ?? {});
  const missing = languages.filter((language) => !available.includes(language));
  if (missing.length)
    throw new ToolInputError(
      "INVALID_TOOL_INPUT",
      `No translation for ${missing.join(", ")}. Available: ${available.join(", ") || "none"}.`,
    );
  return {
    ...result,
    asoCopy: {
      ...copy,
      ...(languages.length
        ? {
            translations: Object.fromEntries(
              languages.map((language) => {
                const { insights: _omitted, ...text } = translations[language];
                return [language, text];
              }),
            ),
          }
        : {}),
    },
    translatedLanguages: available,
  };
}

export function registerStoreListingTools(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  const editorUrl = (projectId: string, variantId?: string | null) =>
    variantId
      ? variantEditorUrl(
          client.credentials.baseUrl,
          "asoCopy",
          projectId,
          variantId,
        )
      : new URL(
          `/asocopy?projectId=${encodeURIComponent(projectId)}`,
          client.credentials.baseUrl,
        ).href;

  server.registerTool(
    "get_store_listing",
    {
      title: "Get Store Listing Text",
      description:
        "Returns saved App Store/Google Play listing copy for the active or specified listing variant, with the languages it is translated into. Pass languages to read those translations. Returns asoCopy:null if none exists. Does not publish or modify store listings.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        variantId: z.string().uuid().optional(),
        languages: z
          .array(z.string().min(2).max(35))
          .min(1)
          .max(20)
          .optional()
          .describe("Translations to read, using keys from translatedLanguages."),
        detail: z
          .enum(["compact", "full"])
          .default("compact")
          .describe(
            "Full returns every translation and the writing insights. It can be very large.",
          ),
      }),
    },
    async ({ projectId, variantId, languages, detail }) => {
      try {
        const result = await client.getAsoCopy(projectId, variantId);
        return ok(
          {
            ...(detail === "full"
              ? result
              : compactListing(result, languages ?? [])),
            editorUrl: editorUrl(projectId, variantId),
          },
          result?.asoCopy ? "Fetched store listing" : "No store listing yet",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "generate_store_listing",
    {
      title: "Generate Store Listing Text",
      description:
        "Generates store-listing text in a new ASO-copy variant using project context and requested options. Optional replaceVariantId retires a prior variant after successful replacement. Does not publish text to Apple or Google.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        creativeBrief: creativeBriefSchema.optional().describe("Focus for the new store listing."),
        targetLanguage: listingLanguageSchema.optional().describe("Language for the new draft, e.g. de or pt-BR."),
        targetStore: z
          .enum(["app_store", "google_play"])
          .optional()
          .describe(
            "Choose Google Play for an 80-character short description on a shared project.",
          ),
        competitorAppIds: z
          .array(z.string().min(1).max(255))
          .max(20)
          .optional()
          .describe(
            "Competitor store app ids to analyze (Apple numeric ids or Play package names).",
          ),
        competitorStoreProvider: z
          .enum(["app_store", "google_play"])
          .optional()
          .describe("Override the competitor store. Numeric Apple IDs stay on the App Store when targeting Google Play."),
        replaceVariantId: z
          .string()
          .uuid()
          .optional()
          .describe(
            "Retire this existing listing variant after the new one saves. Only with explicit user approval.",
          ),
      }),
    },
    async (
      {
        projectId,
        targetStore,
        creativeBrief,
        targetLanguage,
        competitorAppIds,
        competitorStoreProvider,
        replaceVariantId,
      },
      ctx,
    ) => {
      const stop = startProgressHeartbeat(ctx, "Writing store listing text");
      try {
        const provider = competitorStoreProvider ?? targetStore ?? "app_store";
        const result = await client.generateAsoCopy({
          creativeBrief,
          targetLanguage,
          ...(targetStore ? { targetStore } : {}),
          generationId: projectId,
          ...(competitorAppIds?.length
            ? {
                competitorTargets: competitorAppIds.map((appId) => ({
                  appId,
                  storeProvider:
                    !competitorStoreProvider && parseAppStoreId(appId)
                      ? "app_store"
                      : provider,
                })),
              }
            : {}),
          competitorStoreProvider: provider,
          ...(replaceVariantId ? { replaceVariantId } : {}),
        });
        return ok(
          { ...result, editorUrl: editorUrl(projectId, result?.variantId) },
          "Generated store listing",
        );
      } catch (error) {
        return fail(error);
      } finally {
        stop();
      }
    },
  );

  server.registerTool(
    "update_store_listing",
    {
      title: "Update Store Listing Text",
      description:
        "Updates only supplied source-language fields and existing translations in a listing variant. Preserves other fields, insights and languages and enforces store character limits. Editing source text does not automatically translate it or publish it to a store.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        variantId: z.string().uuid().optional(),
        fields: listingFields.optional(),
        translations: z
          .record(z.string().min(2).max(35), localizedFields)
          .optional(),
      }),
    },
    async ({ projectId, variantId, fields, translations }) => {
      try {
        if (
          !Object.keys(fields ?? {}).length &&
          !Object.keys(translations ?? {}).length
        ) {
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Provide fields and/or translations to change.",
          );
        }
        const hasLongSubtitle = [fields, ...Object.values(translations ?? {})].some(
          (patch) =>
            [...(patch?.shortDescription ?? "")].length >
            LIMITS.shortDescriptionIos,
        );
        const platform = hasLongSubtitle
          ? (await client.getProject(projectId))?.project?.platform
          : undefined;
        for (let attempt = 1; ; attempt++) {
          const current = await client.getAsoCopy(projectId, variantId);
          if (!current?.asoCopy) {
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              "This project has no store listing text yet. Call generate_store_listing first.",
            );
          }
          const store =
            current.asoCopy.targetStore ??
            (platform === "ios"
              ? (current.asoCopy.competitorStoreProvider ?? "app_store")
              : "google_play");
          if (hasLongSubtitle && store === "app_store") {
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              `The App Store subtitle (shortDescription) allows ${LIMITS.shortDescriptionIos} characters. Shorten it; nothing was saved.`,
            );
          }
          const { asoCopy, confirmedWhatsNewLanguages } = mergeStoreListing(
            current.asoCopy,
            fields,
            translations,
          );
          try {
            await client.updateAsoCopy({
              generationId: projectId,
              ...(variantId ? { variantId } : {}),
              asoCopy,
              ...(current.updatedAt
                ? { expectedUpdatedAt: current.updatedAt }
                : {}),
              ...(confirmedWhatsNewLanguages.length
                ? { confirmedWhatsNewLanguages }
                : {}),
            });
            break;
          } catch (error) {
            if (
              attempt === 3 ||
              !(error instanceof AppLaunchFlowApiError) ||
              error.status !== 409
            )
              throw error;
          }
        }
        const saved = await client.getAsoCopy(projectId, variantId);
        return ok(
          {
            ...compactListing(saved, Object.keys(translations ?? {})),
            editorUrl: editorUrl(projectId, variantId),
          },
          "Updated store listing",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "translate_store_listing",
    {
      title: "Translate Store Listing Text",
      description:
        "Translates saved listing text into requested languages and refreshes existing translations whose source changed. Does not publish to Apple or Google. Subject to translation allowances.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        variantId: z.string().uuid().optional(),
        targetStore: z
          .enum(["app_store", "google_play"])
          .optional()
          .describe(
            "Select google_play for Play languages and the 80-character limit, including on iOS projects.",
          ),
        targetLanguages: z.array(z.string().min(2).max(35)).min(1).max(100),
      }),
    },
    async ({ projectId, variantId, targetLanguages, targetStore }, ctx) => {
      const stop = startProgressHeartbeat(ctx, "Translating store listing");
      try {
        if (new Set(targetLanguages).size !== targetLanguages.length)
          throw new Error("Choose each language once.");
        const results: { language: string; success: boolean; error?: string }[] =
          [];
        let result;
        for (let i = 0; i < targetLanguages.length; i += 5) {
          try {
            result = await client.translateAsoCopy({
              generationId: projectId,
              ...(variantId ? { variantId } : {}),
              ...(targetStore ? { targetStore } : {}),
              targetLanguages: targetLanguages.slice(i, i + 5),
            });
            if (!Array.isArray(result?.results))
              throw new Error(
                "No translation results returned. Read the saved listing before retrying.",
              );
            results.push(...result.results);
          } catch (error) {
            if (!i) throw error;
            const failure = fail(error);
            return ok(
              {
                partial: true,
                results,
                unconfirmed: targetLanguages.slice(i),
                error: failure.structuredContent.error,
                editorUrl: editorUrl(projectId, variantId),
              },
              `Translation interrupted: ${failure.content[0].text}\nCheck saved translations before retrying unconfirmed languages.`,
            );
          }
        }
        const failed = results.filter((entry) => entry.success === false);
        const reasons = failed
          .map((entry) => `${entry.language} (${entry.error})`)
          .join(", ");
        if (failed.length && failed.length === results.length)
          throw new Error(`Store listing translation failed: ${reasons}`);
        result = { ...result, results };
        return ok(
          { ...result, editorUrl: editorUrl(projectId, variantId) },
          failed.length
            ? `Translated store listing, except: ${reasons}`
            : "Translated store listing",
        );
      } catch (error) {
        return fail(error);
      } finally {
        stop();
      }
    },
  );
}
