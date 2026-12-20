import { draftRef, loadDraft } from "./studio.js";
import { DEVICE_FRAME_GUIDANCE } from "../resources/device-frames.js";
import { McpServer } from "@modelcontextprotocol/server";
import {
  CURRENT_LAYOUT_REVIEW_GUIDANCE,
  RESULT_REVIEW_GUIDANCE,
} from "../result-review-guidance.js";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import {phoneFormatIds, transformOperationSchema} from "./layout-schema.js";
import { expandComposition } from "./screenshot-composition.js";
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

export function registerLayoutTools(
  server: McpServer,
  client: AppLaunchFlowClient,
  reader = false,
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
        "Returns saved screenshot layouts for one variant and language, including independent phone-format layouts, an editor link, a client-rendered preview widget when a language is specified, and a same-target editing read receipt. Main/mobile changes do not implicitly update independent phone formats. Read-only.",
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
        widget:z.boolean().optional().describe("Set false for a document-only read without a second signed widget fetch."),
        previewLayout: z.enum(["mobile", "tablet", "desktop", ...phoneFormatIds]).optional()
          .describe("Focus the widget on a saved layout or format. Defaults to mobile when previewScreens is specified. Does not change the returned document."),
        previewScreens: z.array(z.number().int().nonnegative()).min(1).max(6)
          .refine(ids => new Set(ids).size === ids.length, "Select distinct screens")
          .optional().describe("Preview one to six zero-based screen positions in design order. Use for later screens in long sets. Requires language."),
      }),
    },
    async ({ generationId, language, variantId, sign, widget, previewLayout, previewScreens }, ctx) => {
      try {
        const focus = previewLayout ?? (previewScreens ? "mobile" : undefined);
        if (focus && !language) throw new ToolInputError("INVALID_TOOL_INPUT", "Provide a language for a focused preview.");
        const layout = await client.getLayout({
          generationId,
          language,
          variantId,
          sign,
        });
        const hasEditReceipt = Boolean(language && layout);
        const formatId = focus && focus !== "mobile" && focus !== "tablet" && focus !== "desktop" ? focus : undefined;
        const editorUrl = buildEditorUrl({ generationId, language, variantId, device: focus, formatId });
        const previewUrl = focus && focus !== "mobile" ? null : buildVariantPreviewUrl({ language, variantId });
        let metadata;
        if (widget!==false && hasEditReceipt && hasAnyRenderableScreenshotLayout(layout)) {
          try {
            const signed = sign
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
            metadata = undefined;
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
        const previewTarget = hasEditReceipt && {
          generationId,
          language,
          variantId:
            variantId ?? (layoutResult?.variantId === "default" ? undefined : layoutResult?.variantId) ?? layout?.variant_id,
          previewLayout: focus,
          previewScreens: selection,
        };
        let readReceipt: string | undefined;
        if (!reader && language && layout) {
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
          readBeforeEditSatisfied: !reader && hasEditReceipt,
          readReceipt,
          editTarget: !reader && hasEditReceipt
            ? { generationId, language, variantId }
            : undefined,
          nextStep: !language
            ? "This is a translation list, not an editable layout. Choose a language from these translations and call get_layout again with that language and the same variantId."
            : !layout
              ? "No layout exists for this language and variant. Read an existing translation before editing."
              : reader ? "Inspect this saved variant and language with preview_screenshot_set. Editing requires an authoring connection."
              : "Prefer open_design with this project, variant and language, then edit_design and preview_design for a private comparison. If unavailable, use screenshot_draft and preview_screenshot_set. Only save when authorized. Pass readReceipt and editTarget unchanged to transform_layout. Do not show the receipt to the user.",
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
                data.nextStep,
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
            "Complete override map of Layouts or {composition: inputs} for the keyed formats. Keys include ios-duo-inner and ios-duo-outer. Omit to preserve; {} resets all formats to follow main.",
          ),
        mobileLayout: z
          .record(z.string(), z.any())
          .describe(
            "Complete phone Layout, {draft: {draftId, revision}} with explicit variantId, or {composition: inputs} for a gallery draft. All compact saves require explicit variantId and matching target.",
          ),
        tabletLayout: z
          .record(z.string(), z.any())
          .describe(
            "Complete Layout object for the tablet canvas. Or {composition: inputs} with tablet captures.",
          ),
        desktopLayout: z
          .record(z.string(), z.any())
          .nullable()
          .optional()
          .describe(
            "Omit to preserve desktop. Supply the complete desktop layout or {composition: inputs} with desktop captures to replace it, or null to clear it.",
          ),
      }),
    },
    async (args, ctx) => {
      try {
        const expand = async (value: Record<string, any>, device?: "phone" | "tablet" | "desktop", formatId?: typeof phoneFormatIds[number]) => {
          if (!("composition" in value)) return value;
          if (!args.variantId)
            throw new ToolInputError("INVALID_TOOL_INPUT", "Choose an explicit variantId before saving a composition.");
          return (await expandComposition(client, value, { device, formatId }, true)).layout;
        };
        if ("draft" in args.mobileLayout) {
          if (!args.variantId || Object.keys(args.mobileLayout).length !== 1)
            throw new ToolInputError("INVALID_TOOL_INPUT", "Use an explicit variantId and only {draft} for mobileLayout.");
          args.mobileLayout = await loadDraft(client, args.generationId, draftRef.parse(args.mobileLayout.draft));
        }
        args.mobileLayout = await expand(args.mobileLayout, "phone");
        args.tabletLayout = await expand(args.tabletLayout, "tablet");
        if (args.desktopLayout) args.desktopLayout = await expand(args.desktopLayout, "desktop");
        for (const id of phoneFormatIds) {
          const value = args.formatLayouts?.[id];
          if (value) args.formatLayouts![id] = await expand(value, undefined, id);
        }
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
          metadata = undefined;
        }
        return {
          ...ok(
            { ...saved, editorUrl, previewTarget: {
              generationId: args.generationId, variantId: resolvedVariantId, language: args.language,
              previewLayout: Object.keys(metadata?.layoutResult.layouts ?? {})[0],
            } },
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
        resetAlso: z
          .array(
            z.strictObject({
              language: z.string().trim().min(1).max(32),
              readReceipt: z.string().optional(),
            }),
          )
          .min(1)
          .max(99)
          .optional()
          .describe(
            "Additional languages for an explicitly approved format reset. Read each first. Requires variantId and atomic false. Replaces custom images and fonts with Main. Results are per language.",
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

        if (args.resetAlso) {
          const languages = args.resetAlso.map((row) => row.language);
          if (
            !args.variantId ||
            !args.resetFormat ||
            !args.formatId ||
            args.operations.length ||
            args.layouts ||
            args.atomic !== false ||
            new Set([args.language, ...languages]).size !== languages.length + 1
          )
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              "Bulk reset requires a single formatId, variantId, distinct languages, atomic false and no operations.",
            );
          const keys = args.resetAlso.map((row) => {
            const key = buildReadReceiptKey({
              ...args,
              language: row.language,
            });
            if (
              !(hostedMcpEnabled()
                ? verifyHostedReadReceipt(
                    row.readReceipt,
                    key,
                    client.credentials.token,
                  )
                : layoutReadReceipts.has(key))
            )
              throw new ToolInputError(
                "READ_BEFORE_EDIT_REQUIRED",
                "Read " + row.language + " with get_layout before resetting.",
              );
            return key;
          });
          const response = await client.transformLayout({
            generationId: args.generationId,
            language: args.language,
            variantId: args.variantId,
            formatId: args.formatId,
            resetFormat: true,
            atomic: false,
            operations: [],
            resetAlso: languages,
          });
          for (const key of [receiptKey, ...keys])
            layoutReadReceipts.delete(key);
          return ok(
            response,
            response.success
              ? "Formats reset. Verify fonts and Android captures with preview_layout."
              : "Check per-language results before retrying.",
          );
        }
        const { readReceipt: _readReceipt, ...transformArgs } = args;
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
        if (args.formatId && layoutResult?.layouts?.mobile && !layoutResult.layouts[args.formatId]) {
          layoutResult.layouts = { [args.formatId]: layoutResult.layouts.mobile };
        }
        layoutReadReceipts.delete(receiptKey);

        const editorUrl = buildEditorUrl({
          generationId: args.generationId,
          language: args.language,
          variantId: args.variantId,
          formatId: args.formatId,
          device: layouts?.[0],
        });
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
                changed && changed.length > 6 ? "Use preview_layout with screens for the remaining screens. The widget shows at most six at once." : null,
                `Editor URL: ${editorUrl}`,
                previewUrl ? `Preview URL: ${previewUrl}` : null,
                Array.isArray(transformed.warnings) &&
                transformed.warnings.length
                  ? `Warnings: ${transformed.warnings.join(" ")}`
                  : null,
                "This transform consumed the current read receipt. Call get_layout again before the next direct edit.",
                "For another view use preview_layout with the changed screens. If widgets are unavailable, share the editor link without claiming visual verification.",
              ]
                .filter(Boolean)
                .join("\n"),
            },
          ],
          structuredContent: {
            success: true,
            data: {
              result: transformed,
              previewTarget: {
                generationId: args.generationId,
                variantId: args.variantId ?? transformed.translation?.variant_id ?? layoutResult?.variantId,
                language: args.language,
                previewLayout: args.formatId ?? layouts?.[0],
                previewScreens: focusChanged ? changed.slice(0, 6) : undefined,
              },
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
