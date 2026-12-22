import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { phoneFormatIds } from "./layout-schema.js";
import {
  registerPickerResource,
} from "../ui/picker-resource.js";
import {
  LAYOUT_RESULT_URI,
} from "../ui/layout-result.js";
import { fail, ok } from "./utils.js";

export function registerLayoutTools(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  registerPickerResource(server, client, {
    name: "layout-result",
    uri: LAYOUT_RESULT_URI,
    assetFilename: "layout-result.html",
    assetPrefix: "layout-result",
    description: "Client-rendered screenshot drafts, saved screenshots and social graphics",
  });
  registerPickerResource(server, client, {
    name: "layout-result-v1",
    uri: "ui://applaunchflow/layout-result-v1.html",
    assetFilename: "layout-result.html",
    assetPrefix: "layout-result",
    description: "Client-rendered saved screenshot or social graphics edit",
  });
  function editorUrl(target: {
    projectId: string;
    language?: string;
    variantId?: string;
  }): string {
    const params = new URLSearchParams({ device: "phone" });
    for (const [key, value] of Object.entries(target))
      if (value) params.set(key, value);
    return `${client.credentials.baseUrl}/editor?${params}`;
  }

  server.registerTool(
    "get_layout",
    {
      title: "Get Layout",
      description:
        "Returns the saved screenshot layouts of one variant and language, including independent phone formats, with an editor link. Without a language it lists the saved translations. Read-only.",
      inputSchema: z.object({
        generationId: z.string().uuid(),
        language: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe("Exact language from the variant's translations."),
        variantId: z.string().uuid().optional(),
        sign: z.boolean().optional().describe("Return temporary asset links."),
        devices: z
          .array(z.enum(["mobile", "tablet", "desktop"]))
          .min(1)
          .max(3)
          .optional()
          .describe("Return only these device layouts, e.g. ['mobile']."),
      }),
    },
    async ({ generationId, language, variantId, sign, devices }) => {
      try {
        const saved = await client.getLayout({
          generationId,
          language,
          variantId,
          sign,
        });
        const layout =
          devices && saved && typeof saved === "object"
            ? Object.fromEntries(
                Object.entries(saved).filter(([key]) => {
                  const device = /^(mobile|tablet|desktop)_layout$/.exec(key);
                  return (
                    !device ||
                    devices.includes(device[1] as (typeof devices)[number])
                  );
                }),
              )
            : saved;
        return ok(
          {
            layout,
            editorUrl: editorUrl({ projectId: generationId, language, variantId }),
          },
          !language
            ? "Saved translations. Call get_layout again with one of these languages to read a design."
            : layout
              ? "Inspect this saved variant and language with preview_screenshot_set. Editing requires an authoring connection."
              : "No layout exists for this language and variant.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "reset_layout_format",
    {
      title: "Reset Phone Format",
      description:
        "Drops the custom design of one screenshot format in the listed languages, so it follows the main design again. Removes that format's own images and fonts.",
      inputSchema: z.strictObject({
        projectId: z.string().uuid(),
        variantId: z.string().uuid(),
        formatId: z.enum(phoneFormatIds),
        languages: z
          .array(z.string().trim().min(1).max(32))
          .min(1)
          .max(100)
          .refine(
            (items) => new Set(items).size === items.length,
            "Choose distinct languages.",
          ),
      }),
    },
    async ({ projectId, variantId, formatId, languages }) => {
      try {
        const [language, ...resetAlso] = languages;
        const { success, errors, results, warnings } =
          await client.transformLayout({
            generationId: projectId,
            variantId,
            formatId,
            language,
            resetFormat: true,
            atomic: false,
            operations: [],
            ...(resetAlso.length ? { resetAlso } : {}),
          });
        return ok(
          {
            success,
            formatId,
            languages,
            ...(results ? { results } : {}),
            ...(errors?.length ? { errors } : {}),
            ...(warnings?.length ? { warnings } : {}),
          },
          success
            ? "The format follows the main design again. Open it with open_design to check the result."
            : "Check the result of each language before retrying.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
}
