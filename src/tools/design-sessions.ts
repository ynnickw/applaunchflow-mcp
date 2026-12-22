import { createHash } from "node:crypto";
import { renderDraft, previewAdvice } from "./session-preview.js";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import {
  draftSchema,
  compactLayout,
  expandComposition,
} from "./screenshot-composition.js";
import { fail, ok } from "./utils.js";
import {
  operation,
  editDocument,
  titleGroup,
  copy,
  nodes,
  invalid,
  type Doc,
} from "./design-operations.js";
import {
  revision,
  appendRevision,
  readRevision,
  type Revision,
} from "./revisions.js";
import { phoneFormatIds } from "./layout-schema.js";
import { reviewLayout, previewChecks } from "./design-review.js";

const target = z.strictObject({
  kind: z.enum(["screenshots", "graphics", "video"]).default("screenshots"),
  variantId: z.string().uuid(),
  language: z.string().trim().min(1).max(40),
  device: z.enum(["phone", "tablet", "desktop"]).default("phone"),
  format: z.string().min(1).optional(),
});
const snapshot = z.strictObject({
  target,
  base: z.string(),
  forkedFrom: z.number().int().positive().optional(),
  doc: z.record(z.string(), z.unknown()),
});
type Snapshot = z.infer<typeof snapshot>;
type Target = z.infer<typeof target>;
const indices = z
  .array(z.number().int().nonnegative())
  .min(1)
  .max(10)
  .refine(
    (items) => new Set(items).size === items.length,
    "Choose distinct screens.",
  );
const graphicsDraftSchema = draftSchema.extend({
  platform: z.enum(["ios", "android", "both"]).optional(),
});
function unpack(value: unknown): Snapshot {
  const saved = snapshot.parse(value);
  if (saved.target.kind === "video" && !Array.isArray(saved.doc.scenes))
    invalid("Missing video scenes.");
  if (saved.target.kind === "graphics") graphicsDraftSchema.parse(saved.doc);
  else if (saved.target.kind === "screenshots") draftSchema.parse(saved.doc);
  return saved;
}
function column(t: Target) {
  return t.device === "phone" ? "mobile_layout" : t.device + "_layout";
}
function unsigned<T>(data: T): T {
  return JSON.parse(
    JSON.stringify(data, (k, v) => {
      if (/^signed.*url$/i.test(k)) return undefined;
      if (
        typeof v === "string" &&
        /url$/i.test(k) &&
        /^https?:/.test(v) &&
        /[?&](token|X-Amz-Signature)=/i.test(v)
      )
        return undefined;
      return v;
    }),
  );
}
function fingerprint(data: unknown) {
  return createHash("sha256")
    .update(JSON.stringify(unsigned(data)))
    .digest("hex");
}
async function current(
  client: AppLaunchFlowClient,
  projectId: string,
  t: Target,
) {
  const { variantId, language, kind, format } = t;
  if (kind === "video") {
    if (format) invalid("Video sessions use one saved video.");
    const row = await client.getPromoVideo(projectId, variantId, language);
    const doc = row?.project?.remotion_code ?? row?.config;
    if (
      !Array.isArray(doc?.scenes) ||
      (row.language && row.language !== language)
    )
      invalid("Select an existing video and exact language.");
    return { doc, base: fingerprint(doc), row };
  }
  if (kind === "graphics") {
    if (!format) invalid("Specify one graphics format.");
    const row = await client.getGraphicsFormat(
      projectId,
      format,
      variantId,
      language,
    );
    const doc = row.graphics?.find((g: Doc) => g.format === format)?.layout;
    if (!doc || row.variantId !== variantId || row.language !== language)
      invalid("Select an existing graphics format and language.");
    return { doc, base: fingerprint(doc), row };
  }
  if (format) z.enum(phoneFormatIds).parse(format);
  if (format) {
    const device =
      format === "android-desktop-play"
        ? "desktop"
        : format === "android-tablet-play"
          ? "tablet"
          : "phone";
    if (t.device !== device)
      invalid("Choose the device matching the independent format.");
  }
  const row = await client.getLayout({
    generationId: projectId,
    variantId,
    language,
    sign: false,
  });
  if (
    !row ||
    row.variant_id !== variantId ||
    row.language !== language ||
    !row.updated_at
  )
    invalid("Choose an existing screenshot variant and exact translation.");
  const doc = format ? row.format_layouts?.[format] : row[column(t)];
  return { doc, base: row.updated_at as string, row };
}
function outline(
  s: Snapshot,
  selection?: number[],
  detail = false,
  nodeId?: string,
) {
  const doc: Doc = s.doc;
  if (s.target.kind === "video") {
    const scenes = selection ?? doc.scenes.map((_: unknown, i: number) => i);
    return {
      scenes: scenes.map((index: number) => {
        const scene = doc.scenes[index];
        if (!scene) invalid("Unknown scene.");
        return {
          index,
          ...(detail
            ? scene
            : {
                id: scene.id,
                type: scene.type,
                durationInFrames: scene.durationInFrames,
              }),
        };
      }),
      ...(detail ? { theme: doc.theme } : {}),
    };
  }
  const screens = selection ?? doc.screens.map((_: unknown, i: number) => i);
  return {
    canvas: [doc.canvasWidth, doc.canvasHeight],
    ...(doc.backgroundColor ? { backgroundColor: doc.backgroundColor } : {}),
    ...(doc.themePaletteMode ? { themePaletteMode: doc.themePaletteMode } : {}),
    ...(doc.panoramaBackground ? { hasPanoramaBackground: true } : {}),
    ...(Array.isArray(doc.headers) && doc.headers.length
      ? {
          headers: doc.headers.map((h: Doc) =>
            detail ? h : { id: h.id, zIndex: h.zIndex },
          ),
        }
      : {}),
    screens: screens.map((index: number) => {
      const screen = doc.screens[index];
      if (!screen) invalid("Unknown screen.");
      const elements = nodes(screen)
        .filter(({ n }) => !nodeId || n.id === nodeId)
        .map(({ kind, n }) =>
          detail
            ? { kind, node: n }
            : {
                kind,
                id: n.id,
                role: n.type,
                position: n.position,
                scale: n.scale,
                zIndex: n.zIndex,
                overflow: n.overflow || undefined,
                ...(n.richContent ? { text: copy(n.richContent) } : {}),
              },
        );
      const group = titleGroup(screen, doc.canvasWidth);
      return {
        index,
        id: screen.id,
        ...(screen.backgroundColor
          ? { backgroundColor: screen.backgroundColor }
          : {}),
        elements,
        ...(group.length && !nodeId
          ? { headlineNodeIds: group.map((n) => n.id) }
          : {}),
      };
    }),
  };
}
async function save(client: AppLaunchFlowClient, ref: Revision, s: Snapshot) {
  const { projectId } = ref;
  const { variantId, language, device, format, kind } = s.target;
  const fresh = await current(client, projectId, s.target);
  if (s.base !== fresh.base)
    invalid("The saved design changed. Reopen it before applying these edits.");
  const args = { generationId: projectId, variantId, language };
  if (kind === "video")
    await client.updatePromoVideo({
      projectId,
      variantId,
      language,
      config: s.doc,
    });
  else if (kind === "graphics")
    await client.saveGraphicsFormat({ ...args, format, layout: s.doc });
  else {
    const row = fresh.row;
    const body: Doc = {
      ...args,
      expectedUpdatedAt: fresh.base,
      mobileLayout: row.mobile_layout,
      tabletLayout: row.tablet_layout,
    };
    if (format) body.formatLayouts = { ...row.format_layouts, [format]: s.doc };
    else body[device === "phone" ? "mobileLayout" : device + "Layout"] = s.doc;
    await client.saveLayout(body);
  }
  const url = new URL(
    kind === "video"
      ? "/promovideo"
      : kind === "graphics"
        ? "/graphics"
        : "/editor",
    client.credentials.baseUrl,
  );
  url.search = new URLSearchParams({
    projectId,
    variantId,
    language,
    ...(kind === "screenshots" ? { device } : {}),
    ...(format ? { format } : {}),
  }).toString();
  return ok(
    { saved: true, revision: ref.revision, editorUrl: url.href },
    "Saved. Reopen before editing the saved version.",
  );
}
async function present(
  client: AppLaunchFlowClient,
  ref: Revision,
  s: Snapshot,
  data: Doc,
  selection?: number[],
) {
  const { kind, device, language } = s.target;

  if (kind === "video")
    return ok({
      ...ref,
      ...data,
      preview:
        "Video stills require a saved config. This revision remains unsaved.",
    });
  try {
    const { image, ...preview } = await renderDraft(
      client,
      {
        projectId: ref.projectId,
        layout: s.doc,
        device,
        language,
        screens: selection,
      },
      data.dryRun ? undefined : ref.sessionId + ":" + ref.revision,
    );
    const response = ok({
      ...ref,
      ...data,
      ...(image && kind === "screenshots" ? previewChecks(s.doc, selection) : {}),
      target: s.target,
      ...(s.forkedFrom ? {forkedFrom:s.forkedFrom} : {}),
      preview: { ...preview, screenNumbers: preview.screens?.map((index: number) => index + 1) },
      ...(preview.status === "failed" || preview.status === "expired"
        ? { revisionPreserved: !data.dryRun, next: previewAdvice(preview) }
        : {}),
      ...(preview.status === "pending"
        ? {
            next: "Resume preview_screenshot_set with only projectId and previewId. Do not repeat the edit.",
          }
        : {}),
    });
    return {
      ...response,
      content: [
        ...response.content,
        ...(image
          ? [{ type: "image" as const, mimeType: "image/jpeg", data: image }]
          : []),
      ],
    };
  } catch (error) {
    const result = ok({
      ...ref,
      ...data,
      revisionPreserved: !data.dryRun,
      preview: { status: "unavailable" },
      next: "Retry only the preview. " + fail(error).content[0].text,
    });
    return {
      ...result,
      content: [
        ...result.content,
        {
          type: "text" as const,
          text:
            "Revision available. Preview unavailable. Retry preview only. " +
            fail(error).content[0].text,
        },
      ],
    };
  }
}
export function registerDesignSessions(
  server: McpServer,
  client: AppLaunchFlowClient,
) {
  const read = async (ref: Revision) => unpack(await readRevision(client, ref));
  server.registerTool(
    "open_design",
    {
      title: "Open Design",
      description:
        "Open a private 24-hour revision of a saved variant in one language. Optional replacement layout, gallery composition, or video config starts a new draft without saving. Graphics requires format. Returns compact element IDs and positions.",
      inputSchema: target.extend({
        projectId: z.string().uuid(),
        source: z
          .union([draftSchema, compactLayout, z.record(z.string(), z.unknown())])
          .optional(),
      }),
    },
    async ({ projectId, source, ...t }) => {
      try {
        if (source && "composition" in source && t.kind !== "screenshots")
          invalid("Gallery compositions are for screenshots.");
        const { doc, base } = await current(client, projectId, t);
        const layout =
          source && "composition" in source
            ? (
                await expandComposition(
                  client,
                  source as z.infer<typeof compactLayout>,
                  {
                    device: t.device,
                    formatId: t.format
                      ? z.enum(phoneFormatIds).parse(t.format)
                      : undefined,
                  },
                  true,
                )
              ).layout
            : (source ?? doc);
        if (
          t.kind === "graphics" &&
          source &&
          Array.isArray((layout as Doc)?.screens) &&
          (layout as Doc).screens.length !== 1
        )
          invalid("Social graphics replacement layouts must have exactly one screen.");
        if (t.format && source && !doc)
          invalid(
            "Open a saved independent format before replacing its design.",
          );
        if (!layout)
          invalid(
            "No saved layout for this device or independent format. Supply a new layout explicitly.",
          );
        const s = unpack({ target: t, doc: unsigned(layout), base });
        const info = outline(s);
        const ref = await appendRevision(client, projectId, s);
        return ok(
          { ...ref, target: t, ...info },
          "Private draft. Revisions expire after 24 hours.",
        );
      } catch (e) {
        return fail(e);
      }
    },
  );
  server.registerTool(
    "inspect_design",
    {
      title: "Inspect Design",
      description:
        "Read compact screen or scene summaries, detailed nodes, or the full document of a specific revision. Indexes are zero-based.",
      inputSchema: revision.extend({
        screens: indices.optional(),
        nodeId: z.string().optional(),
        detail: z.enum(["summary", "nodes", "document"]).default("summary"),
      }),
    },
    async ({ screens, nodeId, detail, ...ref }) => {
      try {
        const s = await read(ref);
        return ok({
          ...ref,
          target: s.target,
          ...(detail === "document"
            ? { document: s.doc }
            : outline(s, screens, detail === "nodes", nodeId)),
        });
      } catch (e) {
        return fail(e);
      }
    },
  );
  server.registerTool(
    "edit_design",
    {
      title: "Edit Design",
      description:
        "Apply a batch of up to 100 creative operations to an unsaved revision and return a JPEG for affected screens. Supports full layout/node editing (add_node, delete_node, update_node with dot-notation, update_screen, update_layout, replace_color, set_z_order, set_headline, fit_text, move_by, fit_device, extend_across_screens, replace_capture, apply_style, align, distribute, reorder_screens) and full video editing (update_scene, add_scene, delete_scene, reorder_scenes, update_theme, update_video). Supports undo/redo, fork branching, and dryRun.",
      inputSchema: revision.extend({
        operations: z.array(operation).min(1).max(100).optional(),
        history: z.enum(["undo", "redo"]).optional(),
        fork: z.boolean().optional(),
        preview: z.enum(["affected", "all", "none"]).default("affected"),
        dryRun: z.boolean().optional(),
      }),
    },
    async ({ operations, history, fork, preview, dryRun, ...ref }) => {
      try {
        if (
          (history && (operations || fork || dryRun)) ||
          (!history && !operations && !fork)
        )
          invalid("Choose operations, fork or history.");
        if (history) {
          await read(ref);
          ref.revision += history === "undo" ? -1 : 1;
          if (ref.revision < 1) invalid("Already at first revision.");
        }
        const s = await read(ref);
        const { doc, affected } = editDocument(s.doc, operations ?? [], {
          video: s.target.kind === "video",
          singleScreen: s.target.kind === "graphics",
        });
        const next = unpack({ ...s, ...(fork && !dryRun ? {forkedFrom:ref.revision} : {}), doc: unsigned(doc) });
        const selected =
          preview === "affected" && affected.length && affected.length <= 10
            ? affected
            : undefined;
        const info = {
          affected,
          ...(next.forkedFrom ? {forkedFrom:next.forkedFrom} : {}),
          ...outline(next, selected),
          ...(dryRun ? { dryRun: true } : {}),
        };
        const out =
          history || dryRun
            ? ref
            : await appendRevision(
                client,
                ref.projectId,
                next,
                fork ? undefined : ref,
              );
        if (preview === "none" || next.target.kind === "video")
          return ok({
            ...out,
            ...info,
            ...(next.target.kind === "video"
              ? { preview: "Video stills require a saved config." }
              : {}),
          });
        return await present(client, out, next, info, selected);
      } catch (e) {
        return fail(e);
      }
    },
  );
  server.registerTool(
    "preview_design",
    {
      title: "Preview Design",
      description:
        "Render one revision or compare up to three unsaved revisions as separate JPEGs. No save or export.",
      inputSchema: revision.extend({
        screens: indices.optional(),
        compare: z
          .array(
            z.strictObject({
              sessionId: z.string().uuid(),
              revision: z.number().int().positive(),
            }),
          )
          .min(1)
          .max(2)
          .optional(),
      }),
    },
    async ({ screens, compare, ...ref }) => {
      try {
        const refs = [
          ref,
          ...(compare ?? []).map((c) => ({ ...c, projectId: ref.projectId })),
        ];
        if (refs.every((r) => r.sessionId === ref.sessionId))
          refs.sort((a, b) => a.revision - b.revision);
        const results = await Promise.all(
          refs.map(async (r) => {
            try {
              return await present(client, r, await read(r), {}, screens);
            } catch (error) {
              if (!compare) throw error;
              return ok({
                preview: { status: "unavailable" },
                next: fail(error).content[0].text,
              });
            }
          }),
        );
        let imageIndex = 0;
        const items = results.map((r, i) => {
          const data = r.structuredContent.data as Doc;
          const image = r.content.some((block) => block.type === "image");
          return {
            ...refs[i],
            label: String.fromCharCode(65 + i),
            target: data.target,
            ...(data.forkedFrom ? {forkedFrom:data.forkedFrom} : {}),
            ...(data.reviewHints ? {reviewHints:data.reviewHints} : {}),
            preview: data.preview,
            next: data.next,
            ...(image ? { imageIndex: imageIndex++ } : {}),
          };
        });
        const summary = ok(
          { complete: imageIndex === items.length, items },
          "Images use zero-based imageIndex in comparison order. Only assess returned images. Only the final item is visible to the user. Describe changes in words without referring to visible A/B images. Inspect the top and bottom lines for clipping and artwork overlap before presenting.",
        );
        return {
          ...summary,
          content: [
            ...summary.content,
            ...results.flatMap((r) =>
              r.content.filter((block) => block.type === "image"),
            ),
          ],
        };
      } catch (e) {
        return fail(e);
      }
    },
  );
  server.registerTool(
    "review_design",
    {
      title: "Review Design",
      description:
        "Review an unsaved screenshot or graphics revision for composition, headlines and contrast. Reports structural findings without rendering.",
      inputSchema: revision,
    },
    async (ref) => {
      try {
        const s = await read(ref);
        if (s.target.kind === "video")
          invalid("Video review requires a saved config.");
        return ok(reviewLayout(s.doc, { brand: [], status: [] }));
      } catch (e) {
        return fail(e);
      }
    },
  );
  server.registerTool(
    "save_design",
    {
      title: "Save Design",
      description:
        "Commit an explicitly chosen revision to its original variant, language and device or format. Rechecks the saved version and rejects stale changes. Replaces the scoped design.",
      inputSchema: revision.extend({ target }),
    },
    async ({ target: t, ...ref }) => {
      try {
        const s = await read(ref);
        if (JSON.stringify(t) !== JSON.stringify(s.target))
          invalid("Save target does not match the session.");
        return await save(client, ref, s);
      } catch (e) {
        return fail(e);
      }
    },
  );
}
