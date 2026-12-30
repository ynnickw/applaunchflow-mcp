import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { fail, ok, startProgressHeartbeat } from "./utils.js";
import { SUPPORTED_LANGUAGE_CODES } from "../contracts/languages.js";
import { translationTargetsSchema } from "../contracts/index.js";

export { SUPPORTED_LANGUAGE_CODES };
const translationTargets = translationTargetsSchema(
  SUPPORTED_LANGUAGE_CODES,
);

export const trimmedTranslationTargets = z.preprocess(
  (values) =>
    Array.isArray(values)
      ? values.map((code) => (typeof code === "string" ? code.trim() : code))
      : values,
  translationTargets,
);

export function registerLocalizationTools(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  server.registerTool(
    "translate_layouts",
    {
      title: "Translate Layouts",
      description:
        "Translate existing layouts within plan limits. Preserves language-specific images. Repeating a language resyncs the design and may overwrite edits.",
      inputSchema: z.object({
        generationId: z
          .string()
          .uuid()
          .describe("The project/generation UUID."),
        variantId: z
          .string()
          .uuid()
          .optional()
          .describe(
            "Variant to translate. If omitted, uses the active variant.",
          ),
        targetLanguages: translationTargets.describe(
          "Unique language codes. The source is detected and skipped.",
        ),
        layouts: z
          .array(z.enum(["mobile", "tablet", "desktop"]))
          .min(1)
          .refine(
            (layouts) => new Set(layouts).size === layouts.length,
            "Duplicate layouts are not allowed",
          )
          .optional()
          .describe(
            "Defaults to mobile and tablet. Include desktop only if available.",
          ),
      }),
    },
    async (args, ctx) => {
      const stopHeartbeat = startProgressHeartbeat(
        ctx,
        "Translating screenshot layouts…",
      );
      try {
        const body = {
          ...args,
          layouts: args.layouts || ["mobile", "tablet"],
        };
        return ok(await client.translateLayouts(body), "Translated layouts");
      } catch (error) {
        return fail(error);
      } finally {
        stopHeartbeat();
      }
    },
  );

  server.registerTool(
    "list_translations",
    {
      title: "List Translations",
      description:
        "Lists available screenshot-layout translations and source-language metadata for a project or variant. Read-only.",
      inputSchema: z.object({
        generationId: z.string().uuid(),
        variantId: z.string().uuid().optional(),
      }),
    },
    async ({ generationId, variantId }) => {
      try {
        return ok(
          await client.getLayout({ generationId, variantId }),
          "Fetched translations",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
}
