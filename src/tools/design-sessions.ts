import { createHash } from "node:crypto";
import { renderDraft, previewAdvice } from "./session-preview.js";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { AppLaunchFlowApiError, type AppLaunchFlowClient } from "../client/api.js";
import { screenshotCapture } from "../contracts/index.js";
import {
  draftSchema,
  compactLayout,
  expandComposition,
} from "./screenshot-composition.js";
import { fail, ok } from "./utils.js";
import {
  operation,
  titleGroup,
  copy,
  nodes,
  invalid,
  type Doc,
} from "./design-operations.js";
import {
  applyDesignOperations,
  completeDraft,
  hasClassicFrames,
  hideStoreBadges,
} from "./design-semantics.js";
import {
  revision,
  appendRevision,
  readRevision,
  type Revision,
} from "./revisions.js";
import { phoneFormatIds } from "./layout-schema.js";
import { previewChecks } from "./design-review.js";
import { reviewDraft, type DraftFacts } from "./draft-review.js";
import { zoomLayout, type Band } from "./design-zoom.js";

const NEW_DESIGN = "new";
const DERIVED_FORMAT = "derived";
const MAX_PREVIEW_SCREENS = 10;
const VIDEO_PREVIEW =
  "Video stills need a saved config. Save this revision, look at it with review_promo_video (or preview_promo_video without widget support), then keep editing with the session save_design returns.";
const BADGE_RETRY_MS = 600_000;
let badgesUnsupportedUntil = 0;
const CANVAS = {
  phone: { canvasWidth: 1290, canvasHeight: 2796 },
  tablet: { canvasWidth: 2048, canvasHeight: 2732 },
  desktop: { canvasWidth: 2880, canvasHeight: 1800 },
};

const EDIT_DESIGN = `Apply up to 100 operations to one revision and get a JPEG of the changed screens. Every field of every element is editable and the saved design stays untouched. Batch related changes, look at the image, then refine.
Text: set_headline, style_text (a whole text or one matched phrase), fit_text.
Elements: add_node (also whole screens), duplicate, update_node (dot paths such as model3D.rotationY or backgroundGradient.colors.0, null removes), apply_style (every element of a type), delete_node (without nodeId: the screen), move_by, align, distribute, set_z_order, replace_capture, fit_device, extend_across_screens (with screens: one artwork as a single continuous layer through the set).
Design: update_screen, update_layout (backgrounds, panoramaBackground, themeColors), replace_color, reorder_screens.
Video: update_scene, add_scene, delete_scene, reorder_scenes, update_theme, update_video.
Units are canvas pixels. Screenshots, illustrations, magnifiers, badges and emojis are placed by their center, other elements by their top-left corner. A 3D phone fills a phone screen at scale 3, a handheld pose at about 1.1. The editor catalog lists the fields of each element.
zoom enlarges a band to check small text and edges. fork starts an alternative that can be compared side by side. history steps back or forward, and editing an older revision branches from it. dryRun renders without storing.`;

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
  parent: z
    .strictObject({
      sessionId: z.string().uuid(),
      revision: z.number().int().positive(),
    })
    .optional(),
  doc: z.record(z.string(), z.unknown()),
});
type Snapshot = z.infer<typeof snapshot>;
type Target = z.infer<typeof target>;
const indices = z
  .array(z.number().int().nonnegative())
  .min(1)
  .max(MAX_PREVIEW_SCREENS)
  .refine(
    (items) => new Set(items).size === items.length,
    "Choose distinct screens.",
  );
const sessionDraftSchema = draftSchema.extend({
  screens: z.array(z.record(z.string(), z.unknown())),
});
const graphicsDraftSchema = sessionDraftSchema.extend({
  platform: z.enum(["ios", "android", "both"]).optional(),
});
const templateComposition = z.strictObject({
  composition: z.strictObject({
    templateId: z.string().min(1),
    sources: z.array(screenshotCapture).min(1).max(10),
    platform: z.enum(["ios", "android"]).optional(),
  }),
});
const zoomSchema = z
  .strictObject({
    y: z.number().min(0),
    height: z.number().min(200),
  })
  .describe(
    "Enlarge one horizontal band in canvas units to judge small text, edges or overlaps, e.g. {y: 0, height: 900}.",
  );
const sessionSource = z.strictObject({
  sessionId: z.string().uuid(),
  revision: z.number().int().positive(),
});

function unpack(value: unknown): Snapshot {
  const saved = snapshot.parse(value);
  if (saved.target.kind === "video" && !Array.isArray(saved.doc.scenes))
    invalid("Missing video scenes.");
  if (saved.target.kind === "graphics") graphicsDraftSchema.parse(saved.doc);
  else if (saved.target.kind === "screenshots")
    sessionDraftSchema.parse(saved.doc);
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
interface Current {
  doc?: Doc;
  base: string;
  row?: Doc;
  main?: Doc;
}
async function current(
  client: AppLaunchFlowClient,
  projectId: string,
  t: Target,
): Promise<Current> {
  const { variantId, language, kind, format } = t;
  if (kind === "video") {
    if (format) invalid("Video sessions use one saved video.");
    const row = await client.getPromoVideo(projectId, variantId, language);
    const doc = row?.project?.remotion_code ?? row?.config;
    if (!Array.isArray(doc?.scenes))
      invalid(
        "This variant has no video yet. Create one with create_device_video or generate_promo_video, then open it.",
      );
    if (row.language && row.language !== language)
      invalid(`This video is saved in ${row.language}, not ${language}.`);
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
    if (row.variantId !== variantId || row.language !== language)
      invalid("Select an existing graphics variant and language.");
    const doc = row.graphics?.find((g: Doc) => g.format === format)?.layout;
    if (!doc) return { base: NEW_DESIGN };
    const derived = row.derivedFormats?.includes(format);
    return { doc, base: derived ? DERIVED_FORMAT : fingerprint(doc), row };
  }
  if (format) {
    if (!(phoneFormatIds as readonly string[]).includes(format))
      invalid(
        `Unknown format ${format}. Use one of ${phoneFormatIds.join(", ")}, or omit format for the main design.`,
      );
    const device =
      format === "android-desktop-play"
        ? "desktop"
        : format === "android-tablet-play"
          ? "tablet"
          : "phone";
    if (t.device !== device)
      invalid(`Format ${format} uses device ${device}.`);
  }
  const row = await client.getLayout({
    generationId: projectId,
    variantId,
    language,
    sign: false,
  });
  if (!row) return { base: NEW_DESIGN };
  if (
    row.variant_id !== variantId ||
    row.language !== language ||
    !row.updated_at
  )
    invalid("Choose an existing screenshot variant and exact translation.");
  const main: Doc | undefined = row[column(t)] ?? undefined;
  const doc = format ? row.format_layouts?.[format] : main;
  return {
    doc: doc?.screens?.length ? doc : undefined,
    main: main?.screens?.length ? main : undefined,
    base: row.updated_at as string,
    row,
  };
}
async function projectPlatform(
  client: AppLaunchFlowClient,
  projectId: string,
): Promise<"ios" | "android"> {
  const { project } = await client.getProject(projectId);
  return project?.platform === "android" ? "android" : "ios";
}
async function blankDocument(
  client: AppLaunchFlowClient,
  projectId: string,
  t: Target,
): Promise<Doc> {
  const platform = await projectPlatform(client, projectId);
  if (t.kind !== "graphics")
    return {
      template: "default",
      platform,
      ...CANVAS[t.device],
      backgroundColor: "#ffffff",
      screens: [],
    };
  const { templates } = await client.listSocialTemplates();
  const size = (templates[0]?.formats ?? []).find(
    (item: Doc) => item.id === t.format,
  );
  if (!size)
    invalid(
      `Unknown graphics format ${t.format}. Use browse_social_templates for valid formats.`,
    );
  return {
    template: "social-clean",
    platform,
    canvasWidth: size.width,
    canvasHeight: size.height,
    backgroundColor: "#ffffff",
    screens: [
      { id: "screen-1", index: 0, screenType: 0, screenshots: [], texts: [] },
    ],
  };
}
async function assertVariantLanguage(
  client: AppLaunchFlowClient,
  projectId: string,
  t: Target,
) {
  const { variants = [] } = await client.listVariants(
    projectId,
    t.kind === "graphics" ? "socialGraphics" : "screenshots",
  );
  if (!variants.some((variant: Doc) => variant.id === t.variantId))
    invalid(`This project has no ${t.kind} variant ${t.variantId}.`);
}
function sourceDocument(source: Doc, blank: Doc, t: Target): Doc {
  const doc: Doc = { ...blank, ...source };
  if (
    t.kind === "graphics" &&
    (doc.canvasWidth !== blank.canvasWidth ||
      doc.canvasHeight !== blank.canvasHeight)
  )
    invalid(
      `Format ${t.format} uses a ${blank.canvasWidth}x${blank.canvasHeight} canvas.`,
    );
  if (t.kind === "graphics" && doc.screens?.length !== 1)
    invalid("Social graphics replacement layouts must have exactly one screen.");
  return doc;
}
function round(value: unknown) {
  return typeof value === "number" ? Math.round(value * 1000) / 1000 : value;
}
function summary(kind: string, n: Doc): Doc {
  const text = n.richContent ?? {};
  const base: Doc = {
    kind,
    id: n.id,
    role: n.type === kind ? undefined : n.type,
    position: n.position && {
      x: Math.round(n.position.x),
      y: Math.round(n.position.y),
    },
    scale: round(n.scale),
    width: round(n.width),
    height: round(n.height),
    size: n.size,
    rotation: round(n.rotation) || undefined,
    tiltAngle: round(n.tiltAngle) || undefined,
    zIndex: n.zIndex,
    overflow: n.overflow || undefined,
    hidden: n.hidden || undefined,
  };
  if (kind === "text" || kind === "pill")
    return {
      ...base,
      text: copy(text),
      align: n.align,
      fontSize: text.attrs?.defaultFontSize,
      fontFamily: text.attrs?.defaultFontFamily,
      color: text.attrs?.defaultColor ?? n.textColor,
      backgroundColor: n.backgroundColor,
    };
  if (kind === "screenshot")
    return {
      ...base,
      path: n.path ?? n.iosPath ?? n.androidPath,
      device: n.model3D
        ? [
            n.model3D.modelId,
            ...["rotationX", "rotationY", "rotationZ"].map((key) =>
              round(n.model3D[key] ?? 0),
            ),
          ]
        : (n.tvId ?? n.desktopId ?? n.watchId ?? n.variant3D ?? "classic"),
    };
  if (kind === "magnifier")
    return {
      ...base,
      screenshotId: n.screenshotId,
      sourceRegion: n.sourceRegion,
      spotlightWidth: n.spotlightWidth,
    };
  return {
    ...base,
    text: typeof n.text === "string" ? n.text : undefined,
    label: n.label,
    rating: n.rating,
    presentation: n.presentation,
    emoji: n.emoji,
    path: n.path,
    color: n.color ?? n.primaryColor ?? n.backgroundColor,
  };
}
function sceneSummary({ type, duration, content = {}, ...scene }: Doc): Doc {
  return {
    type,
    seconds: duration ?? undefined,
    text:
      [
        content.title ?? content.headline ?? content.caption ?? content.appName,
        content.subtitle ?? content.subheadline ?? content.tagline,
      ]
        .filter(Boolean)
        .join(" | ") || undefined,
    screenshot: content.screenshotIndex ?? content.screenshotIndexes,
    motion: content.modelAnimation ?? scene.choreography ?? undefined,
    transition: scene.transition?.type,
    hidden: scene.hidden || undefined,
  };
}
function outline(
  s: Snapshot,
  selection?: number[],
  detail: "ids" | "summary" | "nodes" = "summary",
  nodeId?: string,
) {
  const doc: Doc = s.doc;
  const full = detail === "nodes";
  if (s.target.kind === "video") {
    const scenes = selection ?? doc.scenes.map((_: unknown, i: number) => i);
    return {
      scenes: scenes.map((index: number) => {
        const scene = doc.scenes[index];
        if (!scene)
          invalid(`This video has scenes 0 to ${doc.scenes.length - 1}.`);
        return {
          index,
          ...(full ? scene : sceneSummary(scene)),
        };
      }),
      theme: full
        ? doc.theme
        : {
            colors: doc.theme?.colors,
            fontFamily: doc.theme?.typography?.fontFamily,
          },
      ...(full
        ? {}
        : {
            deviceModelId: doc.deviceModelId ?? undefined,
            previewFormat: doc.previewFormat,
          }),
    };
  }
  const screens = selection ?? doc.screens.map((_: unknown, i: number) => i);
  return {
    canvas: [doc.canvasWidth, doc.canvasHeight],
    backgroundColor: doc.backgroundColor,
    ...(doc.backgroundGradient
      ? { backgroundGradient: doc.backgroundGradient }
      : {}),
    ...(doc.themeColors && detail !== "ids"
      ? { themeColors: doc.themeColors }
      : {}),
    ...(doc.themePaletteMode ? { themePaletteMode: doc.themePaletteMode } : {}),
    ...(doc.panoramaBackground
      ? {
          panoramaBackground: full
            ? doc.panoramaBackground
            : doc.panoramaBackground.storagePath,
        }
      : {}),
    ...(doc.headers?.length
      ? {
          headers: doc.headers.map((h: Doc) =>
            full ? h : { id: h.id, position: h.position, zIndex: h.zIndex },
          ),
        }
      : {}),
    screens: screens.map((index: number) => {
      const screen = doc.screens[index];
      if (!screen)
        invalid(
          doc.screens.length
            ? `This design has screens 0 to ${doc.screens.length - 1}.`
            : "This design has no screens yet. Add one with add_node.",
        );
      const found = nodes(screen).filter(({ n }) => !nodeId || n.id === nodeId);
      if (nodeId && !found.length && screens.length === 1)
        invalid(`Element ${nodeId} is not on screen ${index}.`);
      const group = titleGroup(screen, doc.canvasWidth);
      return {
        index,
        id: screen.id,
        ...(screen.backgroundColor
          ? { backgroundColor: screen.backgroundColor }
          : {}),
        ...(screen.backgroundGradient
          ? { backgroundGradient: screen.backgroundGradient }
          : {}),
        ...(screen.backgroundImage
          ? { backgroundImage: screen.backgroundImage.storagePath }
          : {}),
        elements: found.map(({ kind, n }) =>
          full
            ? { kind, node: n }
            : detail === "ids"
              ? `${kind}:${n.id}`
              : summary(kind, n),
        ),
        ...(group.length && !nodeId && detail !== "ids"
          ? { headlineNodeIds: group.map((n) => n.id) }
          : {}),
      };
    }),
  };
}
function editorUrl(client: AppLaunchFlowClient, projectId: string, t: Target) {
  const { kind, variantId, language, device, format } = t;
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
  return url.href;
}
function emptyCanvas(device: keyof typeof CANVAS, platform: unknown): Doc {
  return {
    template: "default",
    platform: platform ?? "ios",
    ...CANVAS[device],
    backgroundColor: "#ffffff",
    screens: [],
  };
}
async function save(client: AppLaunchFlowClient, ref: Revision, s: Snapshot) {
  const { projectId } = ref;
  const { variantId, language, device, format, kind } = s.target;
  if (kind !== "video" && !(s.doc.screens as unknown[]).length)
    invalid("Add at least one screen before saving.");
  const fresh = await current(client, projectId, s.target);
  if (s.base !== fresh.base)
    invalid(
      "The saved design changed after this session opened. To keep these edits, call open_design for the same target with source {sessionId, revision} of this draft, then check and save it.",
    );
  const args = { generationId: projectId, variantId, language };
  if (kind === "video")
    await client.updatePromoVideo({
      projectId,
      variantId,
      language,
      config: s.doc,
    });
  else if (kind === "graphics") {
    if (fresh.row)
      await client.saveGraphicsFormat({ ...args, format, layout: s.doc });
    else
      await client.saveGraphics({
        ...args,
        socialTemplateId: "social-clean",
        socialPrimaryFormat: format,
        graphics: [{ format, layout: s.doc }],
      });
  } else {
    const row: Doc = fresh.row ?? {};
    const body: Doc = {
      ...args,
      ...(fresh.row ? { expectedUpdatedAt: fresh.base } : {}),
      mobileLayout: row.mobile_layout ?? emptyCanvas("phone", s.doc.platform),
      tabletLayout: row.tablet_layout ?? emptyCanvas("tablet", s.doc.platform),
    };
    if (format) body.formatLayouts = { ...row.format_layouts, [format]: s.doc };
    else body[device === "phone" ? "mobileLayout" : device + "Layout"] = s.doc;
    await client.saveLayout(body);
  }
  const saved = {
    saved: true,
    savedRevision: ref.revision,
    editorUrl: editorUrl(client, projectId, s.target),
  };
  try {
    const after = await current(client, projectId, s.target);
    const next = {
      target: s.target,
      base: after.base,
      doc: unsigned(after.doc!),
    };
    const reopened = await appendRevision(client, projectId, next);
    return ok(
      { ...saved, ...reopened },
      "Saved. Continue editing with this sessionId and revision.",
    );
  } catch {
    return ok(saved, "Saved. Reopen the design before editing it again.");
  }
}
function rejectedEdit(error: unknown): boolean {
  return (
    error instanceof AppLaunchFlowApiError &&
    (error.status === 400 || error.status === 422)
  );
}
function revisionTaken(error: unknown): boolean {
  return error instanceof AppLaunchFlowApiError && error.status === 409;
}
function branch({ sessionId, revision }: Revision) {
  return { forkedFrom: revision, parent: { sessionId, revision } };
}
function previewInput(
  ref: { projectId: string },
  s: Snapshot,
  screens?: number[],
  zoom?: Band,
) {
  const layout = zoom ? zoomLayout(s.doc, zoom) : s.doc;
  return {
    projectId: ref.projectId,
    layout: { ...layout, platform: s.doc.platform ?? "both" },
    device: s.target.device,
    language: s.target.language,
    ...(hasClassicFrames(s.doc) ? { classicFrames: true } : {}),
    ...(screens ? { screens } : {}),
  };
}
async function withStoreBadges<T>(
  s: Snapshot,
  run: (s: Snapshot) => Promise<T>,
): Promise<{ result: T; notShown?: string[] }> {
  const { doc, hidden } =
    s.target.kind === "video"
      ? { doc: s.doc, hidden: [] }
      : hideStoreBadges(s.doc);
  if (!hidden.length) return { result: await run(s) };
  if (badgesUnsupportedUntil < Date.now())
    try {
      return { result: await run(s) };
    } catch (error) {
      if (!rejectedEdit(error)) throw error;
    }
  const result = await run({ ...s, doc });
  badgesUnsupportedUntil = Date.now() + BADGE_RETRY_MS;
  return { result, notShown: hidden };
}
async function validateDraft(
  client: AppLaunchFlowClient,
  ref: { projectId: string; revision?: number },
  s: Snapshot,
): Promise<string[]> {
  if (s.target.kind === "video" || !(s.doc.screens as unknown[]).length)
    return [];
  try {
    const { result } = await withStoreBadges(s, (draft) =>
      client.prepareScreenshotPreview(previewInput(ref, draft, [0])),
    );
    return result.warnings ?? [];
  } catch (error) {
    if (!rejectedEdit(error)) return [];
    const message = fail(error).content[0].text;
    invalid(
      ref.revision
        ? `${message}\nNothing changed. Revision ${ref.revision} is still current.`
        : message,
    );
  }
}
async function present(
  client: AppLaunchFlowClient,
  ref: Revision,
  s: Snapshot,
  data: Doc,
  selection?: number[],
  zoom?: Band,
) {
  const { kind } = s.target;
  if (kind === "video")
    return ok({
      ...ref,
      ...data,
      preview: VIDEO_PREVIEW,
    });
  if (!(s.doc.screens as unknown[]).length)
    return ok({
      ...ref,
      ...data,
      preview: { status: "empty" },
      next: "Add a screen with add_node and nodeType screen.",
    });
  try {
    const {
      result: { image, ...preview },
      notShown,
    } = await withStoreBadges(s, (draft) =>
      renderDraft(client, previewInput(ref, draft, selection, zoom), "session"),
    );
    const response = ok({
      ...ref,
      ...data,
      ...(image && kind === "screenshots" ? previewChecks(s.doc, selection) : {}),
      target: s.target,
      ...(s.forkedFrom ? { forkedFrom: s.forkedFrom } : {}),
      preview: {
        ...preview,
        screenNumbers: preview.screens?.map((index: number) => index + 1),
        ...(zoom ? { zoom } : {}),
        ...(notShown
          ? {
              notShown,
              note: "Previews cannot draw these store badges yet. They stay in the design and in exports.",
            }
          : {}),
      },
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
    const reason = fail(error).content[0].text;
    const next = rejectedEdit(error)
      ? `This revision cannot be rendered. ${reason}`
      : `Retry only the preview. ${reason}`;
    const result = ok({
      ...ref,
      ...data,
      revisionPreserved: !data.dryRun,
      preview: { status: "unavailable" },
      next,
    });
    return {
      ...result,
      content: [
        ...result.content,
        {
          type: "text" as const,
          text: `Revision available. Preview unavailable. ${next}`,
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
        "Open a private 24-hour draft of a variant in one language. An empty variant opens as a blank canvas. source starts from something else: \"blank\", a layout, a gallery or template composition, or another draft's {sessionId, revision}. The saved design stays untouched. Graphics requires format. Returns element ids, positions and styles.",
      inputSchema: target.extend({
        projectId: z.string().uuid(),
        source: z
          .union([
            z.literal("blank"),
            sessionSource,
            compactLayout,
            templateComposition,
            z.record(z.string(), z.unknown()),
          ])
          .optional()
          .describe(
            "A layout needs only screens; canvas, platform, ids and node defaults are filled in. For video pass a full config.",
          ),
      }),
    },
    async ({ projectId, source, ...t }) => {
      try {
        const composition =
          source && typeof source === "object" && "composition" in source
            ? (source.composition as Doc)
            : undefined;
        if (composition && t.kind !== "screenshots")
          invalid("Compositions are for screenshots.");
        const saved = await current(client, projectId, t);
        const warnings = new Set<string>();
        const notes: string[] = [];
        let layout: Doc | undefined;
        if (saved.base === NEW_DESIGN)
          await assertVariantLanguage(client, projectId, t);
        if (saved.base === NEW_DESIGN && !source && t.kind === "screenshots") {
          const { rows } = await client.listTranslations(
            projectId,
            t.variantId,
          );
          const languages = rows.map((row) => row.language);
          if (languages.length)
            invalid(
              `This variant has no ${t.language} version yet. Saved languages: ${languages.join(", ")}. Use translate_content to create it, or pass source to design it separately.`,
            );
        }
        if (composition) {
          const input = {
            platform: await projectPlatform(client, projectId),
            ...composition,
          };
          if (composition.templateId) {
            const { platform, ...rest } = input as Doc;
            const result = await client.composeScreenshotLayout({
              platform,
              device: t.device,
              formatId: t.format,
              source: rest,
            });
            result.warnings.forEach((warning) => warnings.add(warning));
            layout = result.layout;
          } else {
            const result = await expandComposition(
              client,
              { composition: input },
              {
                device: t.device,
                formatId: t.format
                  ? z.enum(phoneFormatIds).parse(t.format)
                  : undefined,
              },
              true,
            );
            result.warnings.forEach((warning) => warnings.add(warning));
            layout = result.layout;
          }
        } else if (source === "blank") {
          if (t.kind === "video")
            invalid("Start a video with create_device_video.");
          if (t.format && t.kind === "screenshots" && !saved.doc)
            invalid("Open the main design before starting this format.");
          layout = await blankDocument(client, projectId, t);
          if (saved.doc)
            layout = {
              ...layout,
              canvasWidth: saved.doc.canvasWidth,
              canvasHeight: saved.doc.canvasHeight,
            };
        } else if (source && "sessionId" in source) {
          const from = await read({ ...sessionSource.parse(source), projectId });
          if (from.target.kind !== t.kind || from.target.format !== t.format)
            invalid("Copy a draft of the same kind and format.");
          if (t.kind === "screenshots" && from.target.device !== t.device)
            invalid(`That draft is for ${from.target.device}, not ${t.device}.`);
          layout = from.doc;
        } else if (source) {
          layout =
            t.kind === "video"
              ? (source as Doc)
              : await completeDraft(
                  client,
                  sourceDocument(
                    source as Doc,
                    saved.doc
                      ? {
                          template: saved.doc.template,
                          platform: saved.doc.platform,
                          canvasWidth: saved.doc.canvasWidth,
                          canvasHeight: saved.doc.canvasHeight,
                          backgroundColor: "#ffffff",
                        }
                      : await blankDocument(client, projectId, t),
                    t,
                  ),
                  t.device,
                  warnings,
                );
        } else if (saved.doc) layout = saved.doc;
        else if (t.format && t.kind === "screenshots" && saved.main) {
          const result = await client.composeScreenshotLayout({
            platform: t.format.startsWith("android-") ? "android" : "ios",
            device: t.device,
            formatId: t.format,
            source: { layout: unsigned(saved.main) },
          });
          result.warnings.forEach((warning) => warnings.add(warning));
          layout = result.layout;
          notes.push(`Derived ${t.format} from the main design.`);
        } else if (t.format && t.kind === "screenshots")
          invalid(`Design and save the ${t.device} main design first.`);
        else {
          layout = await blankDocument(client, projectId, t);
          notes.push(
            t.kind === "graphics"
              ? "Nothing is saved for this format yet, so this is a blank canvas. Add elements to screen 0 with add_node."
              : "Nothing is saved for this target yet, so this is a blank canvas. Add screens with add_node.",
          );
        }
        if (saved.base === DERIVED_FORMAT && !source)
          notes.push(
            `${t.format} is not saved yet. This draft is derived from the primary format.`,
          );
        const s = unpack({ target: t, doc: unsigned(layout), base: saved.base });
        if (source || notes.length)
          for (const warning of await validateDraft(client, { projectId }, s))
            warnings.add(warning);
        const info = outline(s);
        const ref = await appendRevision(client, projectId, s);
        return ok(
          {
            ...ref,
            target: t,
            ...info,
            ...(warnings.size ? { warnings: [...warnings] } : {}),
          },
          [...notes, "Private draft. Revisions expire after 24 hours."].join(" "),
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
            : outline(s, screens, detail, nodeId)),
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
      description: EDIT_DESIGN,
      inputSchema: revision.extend({
        operations: z.array(operation).min(1).max(100).optional(),
        history: z.enum(["undo", "redo"]).optional(),
        fork: z.boolean().optional(),
        preview: z.enum(["affected", "all", "none"]).default("affected"),
        zoom: zoomSchema.optional(),
        dryRun: z.boolean().optional(),
      }),
    },
    async ({ operations, history, fork, preview, zoom, dryRun, ...ref }) => {
      try {
        if (
          (history && (operations || fork || dryRun)) ||
          (!history && !operations && !fork)
        )
          invalid("Choose operations, fork or history.");
        if (history) {
          const { parent } = await read(ref);
          if (history === "undo" && ref.revision === 1) {
            if (!parent) invalid("This is the first revision.");
            Object.assign(ref, parent);
          } else ref.revision += history === "undo" ? -1 : 1;
        }
        const s = await read(ref);
        const video = s.target.kind === "video";
        const { doc, affected, warnings } = await applyDesignOperations(
          client,
          s.doc,
          operations ?? [],
          {
            video,
            singleScreen: s.target.kind === "graphics",
            device: s.target.device,
          },
        );
        let next = unpack({
          ...s,
          ...(fork && !dryRun ? branch(ref) : {}),
          doc: unsigned(doc),
        });
        if (operations) {
          const found = await validateDraft(client, ref, next);
          for (const warning of found)
            if (!warnings.includes(warning)) warnings.push(warning);
        }
        const all: number[] = video
          ? []
          : (next.doc.screens as unknown[]).map((_, index) => index);
        const wanted = preview === "affected" && affected.length ? affected : all;
        const selected = wanted.slice(0, MAX_PREVIEW_SCREENS);
        const omitted = wanted.slice(MAX_PREVIEW_SCREENS);
        const info = {
          affected,
          ...(warnings.length ? { warnings } : {}),
          ...(next.forkedFrom ? { forkedFrom: next.forkedFrom } : {}),
          ...(video
            ? outline(next)
            : outline(
                next,
                affected.length ? affected : undefined,
                affected.length && affected.length <= 3 ? "summary" : "ids",
              )),
          ...(omitted.length && preview !== "none"
            ? { notRendered: omitted }
            : {}),
          ...(dryRun ? { dryRun: true } : {}),
        };
        let out: Revision = ref;
        if (!history && !dryRun)
          try {
            out = await appendRevision(
              client,
              ref.projectId,
              next,
              fork ? undefined : ref,
            );
          } catch (error) {
            if (fork || !revisionTaken(error)) throw error;
            next = { ...next, ...branch(ref) };
            out = await appendRevision(client, ref.projectId, next);
            Object.assign(info, {
              forkedFrom: ref.revision,
              note: `Revision ${ref.revision + 1} already exists, so this edit continues in a new session. Use the returned sessionId.`,
            });
          }
        if (preview === "none" || video)
          return ok({
            ...out,
            ...info,
            ...(video
              ? {
                    preview: VIDEO_PREVIEW,
                }
              : {}),
          });
        return await present(client, out, next, info, selected, zoom);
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
        "Render one revision, or up to three side by side with compare, as separate JPEGs. Choose screens to see them larger and zoom to inspect one band. No save or export.",
      inputSchema: revision.extend({
        screens: indices.optional(),
        zoom: zoomSchema.optional(),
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
    async ({ screens, zoom, compare, ...ref }) => {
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
              return await present(client, r, await read(r), {}, screens, zoom);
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
        "Check a screenshot or graphics revision against the project's brand: repeated compositions, wordy, small or low-contrast headlines, duplicate captures, off-brand or misused status colors, missing or low-resolution assets, clipped magnifiers and configuration conflicts. Returns findings with fixes and a visual checklist to apply to the preview. Advice only, it never blocks a design and does not render.",
      inputSchema: revision,
    },
    async (ref, context) => {
      try {
        const s = await read(ref);
        const { kind, device } = s.target;
        if (kind === "video")
          invalid(
            "Videos have no structural review. Save it and look at preview_promo_video.",
          );
        if (!(s.doc.screens as unknown[]).length)
          invalid("Add a screen before reviewing this design.");
        const facts: DraftFacts = await withStoreBadges(s, (draft) =>
          client.prepareScreenshotPreview(previewInput(ref, draft)),
        ).then(
          ({ result }) => result,
          (error) =>
            rejectedEdit(error)
              ? { assetIssues: [fail(error).content[0].text] }
              : {
                  warnings: [
                    "Assets and capture resolution could not be checked. Retry the review.",
                  ],
                },
        );
        return ok(
          await reviewDraft(
            client,
            ref.projectId,
            s.doc,
            device,
            facts,
            context?.mcpReq?.signal,
          ),
          "Judge the look on the images from edit_design or preview_design. No findings does not mean the design is good.",
        );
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
