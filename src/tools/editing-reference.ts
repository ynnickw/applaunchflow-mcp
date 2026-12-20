import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  EDITOR_FEATURES,
  getEditorDefinitions,
  getEditorReference,
} from "../resources/editor-reference.js";
import { fail, ok } from "./utils.js";

export function registerEditingReferenceTool(server: McpServer) {
  server.registerTool(
    "get_editing_reference",
    {
      title: "Get Editor Configuration Reference",
      description:
        "Returns the built-in editing reference for screenshots, social graphics, or promo videos. Includes a symbol index and complete field, enum, coordinate, validator and catalog definitions. Pass symbols with compact:true to fetch several definitions without the workflow notes. For one element's settings, presets and dependencies there is a separate editor options tool. Read-only and available without project access or external resource browsing.",
      inputSchema: z.object({
        feature: z.enum(EDITOR_FEATURES),
        symbol: z
          .string()
          .optional()
          .describe(
            "Exact type/schema/catalog name from the index, e.g. ScreenshotNode, Model3DConfig, SceneDeviceSchema or DeviceCustomMotionSchema.",
          ),
        symbols: z
          .array(z.string().min(1))
          .min(1)
          .max(20)
          .optional()
          .describe("Several exact names from the index, fetched in one call."),
        compact: z
          .boolean()
          .optional()
          .describe(
            "With symbol or symbols: return only the definitions, without workflow instructions.",
          ),
      }),
    },
    async ({ feature, symbol, symbols, compact }) => {
      try {
        const names = symbols
          ? [...(symbol ? [symbol] : []), ...symbols]
          : symbol;
        if (compact && !names) {
          const index = getEditorReference(feature);
          return ok({
            feature,
            roots: index.roots,
            symbols:
              "symbols" in index
                ? index.symbols.flatMap((group) => group.names)
                : [],
          });
        }
        return ok(
          compact && names
            ? getEditorDefinitions(
                feature,
                Array.isArray(names) ? names : [names],
              )
            : getEditorReference(feature, names),
          "Editor configuration reference",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
}
