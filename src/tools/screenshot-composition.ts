import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  galleryCompositionSchema,
  screenshotCapture,
} from "../contracts/index.js";
import { ToolInputError } from "../telemetry.js";
import type { AppLaunchFlowClient } from "../client/api.js";
import { phoneFormatIds, transformOperationSchema } from "./layout-schema.js";
import { fail, ok } from "./utils.js";

function invalid(message: string): never {
  throw new ToolInputError("INVALID_TOOL_INPUT", message);
}
const targetFields = {
  platform: z
    .enum(["ios", "android"])
    .optional()
    .describe("Defaults to ios, or follows formatId."),
  device: z
    .enum(["phone", "tablet", "desktop"])
    .optional()
    .describe("Defaults to phone, or follows formatId. Use tablet for iPad."),
  formatId: z
    .enum(phoneFormatIds)
    .optional()
    .describe("Independent dashboard format. Omit for the main canvas."),
};
const edits = z
  .array(transformOperationSchema)
  .max(100)
  .optional()
  .describe(
    "Raw layout operations {type, target, changes} in canvas coordinates (applaunchflow://schema/transforms). edit_design is easier for changes after opening the result.",
  );
const targetSchema = z.strictObject(targetFields);
type Target = z.infer<typeof targetSchema>;

function resolveTarget(input: Target, expected: Target = {}) {
  const formatId = input.formatId ?? expected.formatId;
  const platform = formatId
    ? formatId.startsWith("android-")
      ? "android"
      : "ios"
    : (input.platform ?? expected.platform ?? "ios");
  const device = formatId
    ? formatId === "android-desktop-play"
      ? "desktop"
      : formatId === "android-tablet-play"
        ? "tablet"
        : "phone"
    : (input.device ?? expected.device ?? "phone");
  for (const t of [input, expected])
    if (
      (t.device && t.device !== device) ||
      (t.platform && t.platform !== platform) ||
      (t.formatId && t.formatId !== formatId)
    )
      invalid(
        "The composition device, platform and format must match the target.",
      );
  return { platform, device, formatId };
}

export const compositionSchema = galleryCompositionSchema.extend({
  ...targetFields,
  operations: edits,
});
type Composition = z.infer<typeof compositionSchema>;

export const compactLayout = z.strictObject({ composition: compositionSchema });

export const draftSchema = z
  .object({
    template: z.string().min(1),
    platform: z.enum(["ios", "android", "both"]),
    canvasWidth: z.number().int().positive(),
    canvasHeight: z.number().int().positive(),
    backgroundColor: z.string().min(1),
    screens: z.array(z.record(z.string(), z.unknown())).min(1),
  })
  .passthrough();

const composeToolSchema = compositionSchema.partial().extend({
  templateId: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Dashboard template ID from {}. Supply sources and replace sample copy before saving.",
    ),
  sources: z
    .array(screenshotCapture)
    .min(1)
    .max(10)
    .optional()
    .describe("Ordered captures for a dashboard template."),
  layout: draftSchema
    .optional()
    .describe(
      "An existing native draft for unsaved edits. Supply its device. Use formatId only to derive a new format from a main layout.",
    ),
});

async function dashboardDraft(
  client: AppLaunchFlowClient,
  target: ReturnType<typeof resolveTarget>,
  source: Record<string, unknown>,
  operations: Composition["operations"],
) {
  const result = await client.composeScreenshotLayout({
    ...target,
    source,
    operations,
  });
  return {
    ...target,
    layout: draftSchema.parse(result.layout),
    warnings: result.warnings,
  };
}

export async function expandComposition(
  client: AppLaunchFlowClient,
  value: unknown,
  expected: Target = {},
  saving = false,
) {
  const input = compactLayout.parse(value).composition;
  const target = resolveTarget(input, expected);
  if (saving && target.formatId !== expected.formatId)
    invalid("Save independent formats in formatLayouts under their formatId.");
  const { platform, device, formatId, operations, ...source } = input;
  return dashboardDraft(client, target, source, operations);
}

export function registerScreenshotComposition(
  server: McpServer,
  client: AppLaunchFlowClient,
) {
  server.registerTool(
    "compose_screenshot_layout",
    {
      title: "Compose Screenshot Layout",
      description:
        "Create an unsaved dashboard Layout for iOS or Android phone, tablet (iPad), desktop or a specific formatId. Use templateId + sources for a dashboard template, layout for a native draft, or direction + panels for a gallery composition. Optional operations edit the draft before saving. {} lists dashboard templates and gallery directions, direction alone returns the phone reference brief. Use dashboard 3d_devices and model3D for framed phones, tablets and desktops. Use spotlights_and_effects for measured UI details. Classic frames in copied drafts are upgraded. For a screen backdrop use backgroundImage on the screen. For a continuous scene use panoramaBackground with screenIds. Keep movable subjects separate. No rendering, upload, save or export.",
      inputSchema: composeToolSchema,
    },
    async (args) => {
      try {
        const { layout, templateId, sources, operations, ...gallery } = args;
        const target = resolveTarget({
          ...args,
          platform:
            args.platform ??
            (layout?.platform === "both" ? undefined : layout?.platform),
        });
        if (layout || templateId || sources) {
          if (
            args.direction ||
            args.panels ||
            args.colors ||
            args.titleFont ||
            (layout && (templateId || sources)) ||
            (!layout && (!templateId || !sources))
          )
            invalid(
              "Choose exactly one source: templateId with sources, a native layout, or direction with panels.",
            );

          const result = await dashboardDraft(
            client,
            target,
            layout ? { layout } : { templateId, sources },
            operations,
          );
          return ok(
            result,
            "Unsaved dashboard layout. Preview the returned layout with its device and platform. Replace any sample content before saving.",
          );
        }
        if (args.panels || args.colors || args.titleFont || operations) {
          const result = await expandComposition(client, { composition: args });
          return ok(
            result,
            "Unsaved draft. Preview with the returned device and platform. Use this layout or the same {composition: inputs} for preview and save.",
          );
        }
        if (gallery.direction)
          return ok(
            {
              ...(await client.screenshotDirections(gallery.direction)),
              ...target,
            },
            "Dimensions refer to the base phone design. Compose with the target captures for final geometry. Use list_media kind illustrations for sharedPath or project paths, editor_catalog for annotationId and curatedElementId. Omit optional art when unavailable.",
          );
        return ok(
          {
            platforms: ["ios", "android"],
            devices: ["phone", "tablet", "desktop"],
            formatIds: phoneFormatIds,
            ...(await client.screenshotDirections()),
          },
          "Use a dashboard templateId with sources, or choose a gallery direction and call again with direction for its reference brief.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
}
