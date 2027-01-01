import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  galleryCompositionSchema,
  screenshotCapture,
} from "../contracts/index.js";
import { invalid } from "../telemetry.js";
import type { AppLaunchFlowClient } from "../client/api.js";
import { phoneFormatIds, transformOperationSchema } from "./layout-schema.js";
import { fail, ok } from "./utils.js";

const targetFields = {
  platform: z
    .enum(["ios", "android"])
    .optional()
    .describe("Follows the format, layout or platform-specific captures. Defaults to ios for unscoped inputs."),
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
    "Unsaved transform_layout operations in target canvas coordinates.",
  );
const targetSchema = z.strictObject(targetFields);
type Target = z.infer<typeof targetSchema>;

function capturePlatform(paths: string[]) {
  const platforms = new Set(paths.flatMap(path => {
    const parts = path.split("/");
    return parts.length === 3 ? [parts[1]] : [];
  }));
  if (platforms.size > 1) invalid("Use captures from one platform per composition.");
  if (platforms.has("android")) return "android";
  if (platforms.has("ios")) return "ios";
}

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
  const layout = draftSchema.parse(result.layout);
  if (layout.platform !== target.platform && layout.platform !== "both")
    invalid("The composed layout does not match the requested platform.");
  return {
    ...target,
    layout: { ...layout, platform: target.platform },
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
  const inferred = capturePlatform(input.panels.flatMap(panel => panel.sources ?? []));
  if (saving && !input.platform && !expected.platform && !input.formatId && !expected.formatId && !inferred)
    invalid("Set composition.platform to ios or android before saving unscoped captures.");
  const target = resolveTarget(
    { ...input, platform: input.platform ?? inferred },
    { ...expected, platform: expected.platform ?? inferred },
  );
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
        "Explicit custom design only. Compose an unsaved layout for a device or formatId from templateId and sources, a native layout or direction and panels. Empty input lists templates and directions. Use model3D for devices. No render, upload or save.",
      inputSchema: composeToolSchema,
    },
    async (args) => {
      try {
        const { layout, templateId, sources, operations, ...gallery } = args;
        const target = resolveTarget({
          ...args,
          platform:
            args.platform ??
            (layout?.platform === "both" ? undefined : layout?.platform) ?? capturePlatform(sources ?? []),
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
            "Dimensions refer to the base phone design. Compose with the target captures for final geometry. Use list_illustrations for sharedPath or project paths, browse_editor_catalog for annotationId and curatedElementId. Omit optional art when unavailable.",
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
