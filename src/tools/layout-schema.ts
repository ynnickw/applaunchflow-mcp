import { z } from "zod";

export const phoneFormatIds = [
  "ios-6.9",
  "ios-6.5",
  "ios-6.3",
  "ios-6.1",
  "ios-duo-inner",
  "ios-duo-outer",
  "android-preview",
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
        "update_node merges changes. replace_color uses {find, replace} across matches. reorder uses changes.order with screen IDs in reading order or layer IDs back to front. Layer order spans all node types.",
      ),
    target: z.strictObject({
      nodeType: z
        .string()
        .describe(
          "layout, screen, text, screenshot, illustration, magnifier, pill, badge, blob, rating, logo, emoji, header, panoramaBackground or backgroundImage.",
        ),
      nodeId: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe(
          "Omit to affect every matching node in the targeted screens.",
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
          "Zero-based screen indices. Defaults to all screens.",
        ),
    }),
    changes: z
      .record(z.string(), z.any())
      .describe(
        "Nested dot paths allowed. Null removes a field. Use project-relative asset paths, storagePath for backgrounds and model3D for new devices.",
      ),
    platform: z
      .enum(["ios", "android"])
      .optional()
      .describe(
        "Screenshot path override. Omit to replace both platforms and clear overrides.",
      ),
  })
  .superRefine((operation, ctx) => {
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
