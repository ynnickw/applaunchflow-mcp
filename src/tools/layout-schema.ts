import { z } from "zod";
import { DEVICE_FRAME_GUIDANCE } from "../resources/device-frames.js";

export const phoneFormatIds = [
  "ios-6.5",
  "ios-6.3",
  "ios-6.1",
  "ios-duo-inner",
  "ios-duo-outer",
  "android-play-high",
  "android-tablet-play",
  "android-desktop-play",
] as const;

export const transformOperationSchema = z
  .strictObject({
    type: z
      .enum([
        "update_node",
        "delete_node",
        "add_node",
        "reorder",
        "replace_color",
        "bring_to_front",
        "send_to_back",
      ])
      .describe(
        "Operation type. update_node merges changes into every matched node (null removes a field). " +
          "replace_color is a find-and-replace for colors across the layout — use it for bulk color changes instead of updating each text node individually. " +
          "Example: {type:'replace_color', target:{nodeType:'screen'}, changes:{find:'#F6EFE9', replace:'#7C3AED'}} replaces that color everywhere (text marks, icon colors, backgrounds). " +
          "Use screens:'all' to replace across all screens, or screens:[6] for a single screen. " +
          "For screens reorder takes changes.order as the screen IDs in reading order. For layers reorder takes changes.order (node ids back-to-front) and permutes the zIndex values those nodes already have. " +
          "bring_to_front / send_to_back move the matched node(s) above / below every other element on their screen (all node types share one zIndex order per screen).",
      ),
    target: z.strictObject({
      nodeType: z
        .string()
        .describe(
          "REQUIRED. The node type to target: 'layout' (layout-level fields: backgroundColor, backgroundGradient, colorRefs, orientation, screenshotGap, phoneFormatImagesOnly, layerGroups, themeColors {role: hex} recoloring linked elements like the editor's Theme panel, themePaletteMode 'v1'|'v2'), " +
            "'screen', 'text', 'screenshot', 'illustration', 'magnifier', 'pill', 'badge', 'blob', 'rating', 'logo', 'emoji', 'header', 'panoramaBackground', 'backgroundImage'.",
        ),
      nodeId: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe(
          "Optional. Target a specific node by id. If omitted, the operation applies to ALL nodes of nodeType in the target screens.",
        ),
      selector: z
        .string()
        .regex(
          /^(?:screen[_:]\d+|screenId:\S.*|all[_:](?:texts|headers))$/,
          "Use screenId:<id> or screens: [index].",
        )
        .optional()
        .describe(
          "Optional. Target screens by id: 'screenId:<id>'. Do NOT use '#' prefix.",
        ),
      screens: z
        .union([
          z.literal("all"),
          z.array(z.number().int().nonnegative()).min(1),
        ])
        .optional()
        .describe(
          "Optional. Target specific screens by index array (e.g. [0, 1, 2]) or 'all' for every screen. If omitted, targets all screens.",
        ),
    }),
    changes: z
      .record(z.string(), z.any())
      .describe(
        "Fields to set. Dot paths can edit a nested array entry such as richContent.content.0.content.0.text. A null value REMOVES that field: {backgroundGradient:null}, {shadow:null}, {iosPath:null}. " +
          DEVICE_FRAME_GUIDANCE +
          " Asset fields: screenshot.path, illustration.path / logo.path, screen backgroundImage.storagePath, panoramaBackground.storagePath — relative project paths from upload_asset / list_assets.",
      ),
    platform: z
      .enum(["ios", "android"])
      .optional()
      .describe(
        "Screenshot path changes only. Omit to replace the image on BOTH platforms (clears iosPath/androidPath overrides, like the editor's Replace). Set to store changes.path as that platform's override only.",
      ),
  })
  .superRefine((operation, ctx) => {
    // Require nodeType for all operations except replace_color
    if (!operation.target.nodeType && operation.type !== "replace_color") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["target", "nodeType"],
        message: "nodeType is required in target",
      });
      return;
    }

    const payload: Record<string, unknown> =
      operation.changes?.node &&
      typeof operation.changes.node === "object" &&
      !Array.isArray(operation.changes.node)
        ? operation.changes.node
        : operation.changes;

    if (operation.type === "add_node") {
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["changes"],
          message: "add_node requires a node object in changes or changes.node",
        });
        return;
      }

      if (typeof payload.id !== "string" || payload.id.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["changes", "id"],
          message: "add_node requires a non-empty id field",
        });
      }

      if (
        operation.target.nodeType === "screen" &&
        ("text" in payload || "screenshotPath" in payload)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["changes"],
          message:
            "When adding a screen, only provide the screen container fields. Add screenshot and text nodes with separate add_node operations targeting that screen index.",
        });
      }
    }
  });
