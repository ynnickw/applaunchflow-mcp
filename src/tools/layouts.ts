import { packCatalogPayload } from "../ui/catalog-payload.js";
import { DEVICE_FRAME_GUIDANCE } from "../resources/device-frames.js";
import { McpServer } from "@modelcontextprotocol/server";
import {
  CURRENT_LAYOUT_REVIEW_GUIDANCE,
  RESULT_REVIEW_GUIDANCE,
} from "../result-review-guidance.js";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { ToolInputError } from "../telemetry.js";
import {
  pickerToolMeta,
  registerPickerResource,
} from "../ui/picker-resource.js";
import {
  hasAnyRenderableScreenshotLayout,
  LAYOUT_RESULT_URI,
  screenshotResultMetadata,
} from "../ui/layout-result.js";
import {
  createHostedReadReceipt,
  fail,
  hostedMcpEnabled,
  ok,
  verifyHostedReadReceipt,
} from "./utils.js";

const phoneFormatIds = [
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
        .string().trim().min(1)
        .optional()
        .describe(
          "Optional. Target a specific node by id. If omitted, the operation applies to ALL nodes of nodeType in the target screens.",
        ),
      selector: z
        .string().regex(/^(?:screen[_:]\d+|screenId:\S.*|all[_:](?:texts|headers))$/, "Use screenId:<id> or screens: [index].")
        .optional()
        .describe(
          "Optional. Target screens by id: 'screenId:<id>'. Do NOT use '#' prefix.",
        ),
      screens: z
        .union([z.literal("all"), z.array(z.number().int().nonnegative()).min(1)])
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
  // Existing conversations may still request the previous resource identity.
  registerPickerResource(server, client, {
    name: "layout-result-v1",
    uri: "ui://applaunchflow/layout-result-v1.html",
    assetFilename: "layout-result.html",
    assetPrefix: "layout-result",
    description: "Client-rendered saved screenshot or social graphics edit",
  });
  const layoutReadReceipts = new Map<string, number>();

  function buildReadReceiptKey(args: {
    generationId: string;
    language: string;
    variantId?: string;
  }): string {
    return [args.generationId, args.language, args.variantId || "default"].join(
      "::",
    );
  }

  function buildEditorUrl(args: {
    generationId: string;
    language?: string;
    variantId?: string;
    formatId?: string;
    device?: string;
  }): string {
    const params = new URLSearchParams({
      projectId: args.generationId,
      device: args.device === "desktop" || args.formatId === "android-desktop-play"
        ? "desktop" : args.device === "tablet" || args.formatId === "android-tablet-play"
          ? "tablet" : "phone",
    });

    if (args.variantId) {
      params.set("variantId", args.variantId);
    }

    if (args.language) {
      params.set("language", args.language);
    }

    if (args.formatId) params.set("format", args.formatId);
    return `${client.credentials.baseUrl}/editor?${params.toString()}`;
  }

  function buildVariantPreviewUrl(args: {
    language?: string;
    variantId?: string;
  }): string | null {
    if (!args.variantId) {
      return null;
    }

    const params = new URLSearchParams({
      device: "phone",
    });

    if (args.language) {
      params.set("language", args.language);
    }

    return `${client.credentials.baseUrl}/api/variants/${args.variantId}/preview?${params.toString()}`;
  }

  server.registerTool(
    "get_layout",
    {
      title: "Get Layout",
      _meta: pickerToolMeta(LAYOUT_RESULT_URI),
      description:
        "For low-resolution inspection use previewOnly:true with language in widget hosts. This renders locally without using the server preview allowance or granting an edit receipt. Otherwise returns saved screenshot layouts for one variant and language, including independent phone-format layouts, an editor link, a client-rendered preview widget when a language is specified, and a same-target editing read receipt. Main/mobile changes do not implicitly update independent phone formats. Read-only.",
      inputSchema: z.object({
        generationId: z.string().uuid(),
        language: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe(
            "Required for editing: use the exact language from the project's translations. If omitted, this only lists translations; call get_layout again with a returned language before transform_layout.",
          ),
        variantId: z.string().uuid().optional(),
        sign: z.boolean().optional(),
        previewOnly: z.boolean().optional().describe("Inspect saved screens in the client widget without returning layout JSON or an editing receipt. Requires language."),
        previewLayout: z.enum(["mobile", "tablet", "desktop", ...phoneFormatIds]).optional()
          .describe("Focus the widget on a saved layout or format. Defaults to mobile when previewScreens is specified. Does not change the returned document."),
        previewScreens: z.array(z.number().int().nonnegative()).min(1).max(6)
          .refine(ids => new Set(ids).size === ids.length, "Select distinct screens")
          .optional().describe("Preview one to six zero-based screen positions in design order. Use for later screens in long sets. Requires language."),
      }),
    },
    async ({ generationId, language, variantId, sign, previewOnly, previewLayout, previewScreens }, ctx) => {
      try {
        const focus = previewLayout ?? (previewScreens ? "mobile" : undefined);
        if ((focus || previewOnly) && !language) throw new ToolInputError("INVALID_TOOL_INPUT", "Provide a language for a focused preview.");
        const layout = await client.getLayout({
          generationId,
          language,
          variantId,
          sign: previewOnly || sign,
        });
        const hasEditReceipt = Boolean(language && layout);
        const formatId = focus && focus !== "mobile" && focus !== "tablet" && focus !== "desktop" ? focus : undefined;
        const editorUrl = buildEditorUrl({ generationId, language, variantId, device: focus, formatId });
        const previewUrl = focus && focus !== "mobile" ? null : buildVariantPreviewUrl({ language, variantId });
        let metadata;
        if (hasEditReceipt && hasAnyRenderableScreenshotLayout(layout)) {
          try {
            const signed = previewOnly || sign
              ? layout
              : await client.getLayout({
                  generationId,
                  language,
                  variantId,
                  sign: true,
                });
            metadata = screenshotResultMetadata(signed, {
              projectId: generationId,
              variantId,
              language,
              editorUrl,
              mode: "current",
            });
          } catch {
            /* The read succeeded even if the signed widget preview could not be loaded. */
          }
        }
        if (metadata && focus) {
          const selected = metadata.layoutResult.layouts[focus] as { screens: unknown[] } | undefined;
          if (!selected || previewScreens?.some(index => index >= selected.screens.length))
            throw new ToolInputError("INVALID_TOOL_INPUT", `Check previewScreens and previewLayout. ${focus} has ${selected?.screens.length ?? 0} saved screens.`);
          metadata.layoutResult.layouts = { [focus]: selected };
        }
        const selection = previewScreens
          ? [...previewScreens].sort((a, b) => a - b)
          : undefined;
        const layoutResult = metadata && {
          ...metadata.layoutResult,
          ...(selection ? { previewScreens: selection } : {}),
        };
        const previewTarget = layoutResult && {
          generationId,
          language,
          variantId:
            layoutResult.variantId === "default"
              ? undefined
              : layoutResult.variantId,
          previewLayout: focus,
          previewScreens: selection,
        };
        if (previewOnly) {
          if (!layoutResult)
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              "No saved screens available for this language and variant.",
            );
          const message =
            "Client preview requested. No server preview used. " +
            CURRENT_LAYOUT_REVIEW_GUIDANCE +
            " If this host cannot display widgets, open the editor. For edits, read get_layout without previewOnly first.";
          return {
            _meta: { layoutResult: packCatalogPayload(layoutResult) },
            content: [
              {
                type: "text" as const,
                text: message + "\nEditor URL: " + editorUrl,
              },
            ],
            structuredContent: {
              success: true,
              data: { editorUrl, previewTarget },
              message,
            },
          };
        }
        let readReceipt: string | undefined;
        if (language && layout) {
          const receiptKey = buildReadReceiptKey({
            generationId,
            language,
            variantId,
          });
          layoutReadReceipts.set(receiptKey, Date.now());
          if (hostedMcpEnabled()) {
            readReceipt = createHostedReadReceipt(
              receiptKey,
              client.credentials.token,
            );
          }
        }

        const data = {
          layout,
          editorUrl,
          previewUrl,
          previewTarget,
          readBeforeEditSatisfied: hasEditReceipt,
          readReceipt,
          editTarget: hasEditReceipt
            ? { generationId, language, variantId }
            : undefined,
          nextStep: !language
            ? "This is a translation list, not an editable layout. Choose a language from these translations and call get_layout again with that language and the same variantId. Then pass its readReceipt to transform_layout."
            : !layout
              ? "No layout exists for this language and variant. Read an existing translation before editing."
              : "Pass readReceipt and editTarget unchanged to transform_layout. Do not show the receipt to the user.",
        };

        return {
          ...(layoutResult ? { _meta: { layoutResult } } : {}),
          content: [
            {
              type: "text" as const,
              text: [
                "Fetched layout data.",
                metadata ? CURRENT_LAYOUT_REVIEW_GUIDANCE : null,
                `Editor URL: ${editorUrl}`,
                previewUrl ? `Preview URL: ${previewUrl}` : null,
                hasEditReceipt
                  ? "A fresh get_layout read is now recorded for this generation/language/variant and can be used for one transform_layout call."
                  : data.nextStep,
                // Some hosts expose only content to the model. Include the same
                // data here so they can inspect the layout and pass its receipt.
                JSON.stringify(data, null, 2),
              ]
                .filter(Boolean)
                .join("\n"),
            },
          ],
          structuredContent: {
            success: true,
            data,
            message: "Fetched layout data",
          },
        };
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "save_layout",
    {
      title: "Save Layout",
      _meta: pickerToolMeta(LAYOUT_RESULT_URI),
      description:
        "Replaces complete saved screenshot layouts for the specified device sizes and language. Omitted formatLayouts preserves independent formats; an empty map resets them. Main layouts do not overwrite independent phone-format layouts. " + DEVICE_FRAME_GUIDANCE,
      inputSchema: z.object({
        generationId: z.string().uuid(),
        language: z.string(),
        variantId: z.string().uuid().optional(),
        formatLayouts: z
          .partialRecord(z.enum(phoneFormatIds), z.record(z.string(), z.any()))
          .optional()
          .describe(
            "Complete phone-format override map. Keys include ios-duo-inner and ios-duo-outer. Omit to preserve; {} resets all formats to follow main.",
          ),
        mobileLayout: z
          .record(z.string(), z.any())
          .describe(
            "Complete Layout object for the phone canvas. Shape documented in applaunchflow://schema/layout.",
          ),
        tabletLayout: z
          .record(z.string(), z.any())
          .describe(
            "Complete Layout object for the tablet canvas. Same shape as mobileLayout, different canvasWidth/canvasHeight.",
          ),
        desktopLayout: z
          .record(z.string(), z.any())
          .nullable()
          .optional()
          .describe(
            "Omit to preserve desktop. Supply the complete desktop layout to replace it, or null to clear it.",
          ),
      }),
    },
    async (args, ctx) => {
      try {
        const saved = await client.saveLayout(args);
        layoutReadReceipts.delete(buildReadReceiptKey(args));
        const resolvedVariantId =
          saved?.translation?.variant_id ?? args.variantId;
        const editorUrl = buildEditorUrl({
          generationId: args.generationId,
          language: args.language,
          variantId: resolvedVariantId,
        });
        let metadata;
        try {
          const signed = await client.getLayout({
            generationId: args.generationId,
            language: args.language,
            variantId: resolvedVariantId,
            sign: true,
          });
          metadata = screenshotResultMetadata(signed, {
            projectId: args.generationId,
            variantId: resolvedVariantId,
            language: args.language,
            editorUrl,
            mode: "edit",
          });
        } catch {
          /* Never ask the user to repeat a saved edit for a preview failure. */
        }
        return {
          ...ok(
            { ...saved, editorUrl },
            metadata
              ? `Saved layout. ${RESULT_REVIEW_GUIDANCE}`
              : "Saved layout. The preview is unavailable; open the editor without repeating the save.",
          ),
          ...(metadata ? { _meta: metadata } : {}),
        };
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "transform_layout",
    {
      title: "Transform Layout",
      _meta: pickerToolMeta(LAYOUT_RESULT_URI),
      description:
        "Applies scoped operations to saved screenshot layouts. Put screens and selector inside each operation target. Hosted edits require a fresh same-target read receipt. Every target requires nodeType; missing nodeId matches all nodes of that type within the selected screens. Dot-notation preserves sibling fields; null removes a field. Defaults to mobile only. Independent formatId edits and resetFormat are supported. Layout, font, device and asset validation occurs before saving.",
      inputSchema: z.strictObject({
        generationId: z.string().uuid(),
        language: z.string(),
        variantId: z.string().uuid().optional(),
        formatId: z
          .enum(phoneFormatIds)
          .optional()
          .describe(
            "Edit this phone format instead of mobile/tablet/desktop. Never combine with layouts. Existing independent formats do not follow later mobile edits.",
          ),
        resetFormat: z
          .boolean()
          .optional()
          .describe(
            "With formatId and no operations, remove that format override so it follows the main layout again. Requires a fresh get_layout read receipt.",
          ),
        atomic: z.boolean().optional(),
        layouts: z
          .array(z.enum(["mobile", "tablet", "desktop"]))
          .optional()
          .describe(
            "Which layout sizes to transform. Defaults to ['mobile']; include 'tablet' / 'desktop' only when the user asks for them.",
          ),
        operations: z.array(transformOperationSchema).default([]),
        readReceipt: z
          .string()
          .optional()
          .describe(
            "Hosted connector only: pass the readReceipt returned by the immediately preceding get_layout call.",
          ),
      }),
    },
    async (args, ctx) => {
      try {
        const receiptKey = buildReadReceiptKey({
          generationId: args.generationId,
          language: args.language,
          variantId: args.variantId,
        });

        const hasReceipt = hostedMcpEnabled()
          ? verifyHostedReadReceipt(
              args.readReceipt,
              receiptKey,
              client.credentials.token,
            )
          : layoutReadReceipts.has(receiptKey);
        if (!hasReceipt) {
          return fail(
            new ToolInputError(
              "READ_BEFORE_EDIT_REQUIRED",
              "Call get_layout first for this generation/language/variant before transform_layout. Direct layout editing is locked until the current layout has been read.",
            ),
          );
        }

        const { readReceipt: _readReceipt, ...transformArgs } = args;
        // The documented default is phone only; send it explicitly so older
        // servers that defaulted to every device size behave the same.
        const layouts =
          transformArgs.formatId || transformArgs.layouts?.length
            ? transformArgs.layouts
            : ["mobile" as const];
        const response = await client.transformLayout({
          ...transformArgs,
          ...(layouts ? { layouts } : {}),
          includeResultPreview: true,
        });
        const { layoutResult, ...transformed } = response;
        layoutReadReceipts.delete(receiptKey);

        const editorUrl = buildEditorUrl({
          generationId: args.generationId,
          language: args.language,
          variantId: args.variantId,
          formatId: args.formatId,
          device: layouts?.[0],
        });
        // The generic variant preview is the main canvas. The edit-result
        // widget above and the format-specific editor URL show this format.
        const previewUrl = args.formatId || (layouts?.[0] && layouts[0] !== "mobile")
          ? null
          : buildVariantPreviewUrl({
              language: args.language,
              variantId: args.variantId,
            });

        const changed = transformed.updatedScreens as number[] | undefined;
        const rendered = Object.values(layoutResult?.layouts ?? {}) as { screens?: unknown[] }[];
        const focusChanged = Array.isArray(changed) && changed.some(i => i >= 6) &&
          rendered.length === 1 && changed.every(i => i >= 0 && i < (rendered[0].screens?.length ?? 0));
        return {
          ...(layoutResult
            ? { _meta: { layoutResult: { ...layoutResult, editorUrl, ...(focusChanged ? { previewScreens: changed.slice(0, 6) } : {}) } } }
            : {}),
          content: [
            {
              type: "text" as const,
              text: [
                transformed.partialSuccess
                  ? "Applied layout transform partially; inspect the reported errors."
                  : "Applied layout transform.",
                layoutResult ? RESULT_REVIEW_GUIDANCE : null,
                changed && changed.length > 6 ? "Use get_layout with previewOnly:true and previewScreens for the remaining screens. The widget shows at most six at once." : null,
                `Editor URL: ${editorUrl}`,
                previewUrl ? `Preview URL: ${previewUrl}` : null,
                Array.isArray(transformed.warnings) &&
                transformed.warnings.length
                  ? `Warnings: ${transformed.warnings.join(" ")}`
                  : null,
                "This transform consumed the current read receipt. Call get_layout again before the next direct edit.",
                "If your host does not render the preview widget or provide a snapshotId, fall back to preview_screenshots scoped to the changed screens.",
              ]
                .filter(Boolean)
                .join("\n"),
            },
          ],
          structuredContent: {
            success: true,
            data: {
              result: transformed,
              editorUrl,
              previewUrl,
              nextEditRequiresFreshRead: true,
            },
            message: "Applied layout transform",
          },
        };
      } catch (error) {
        return fail(error);
      }
    },
  );
}
