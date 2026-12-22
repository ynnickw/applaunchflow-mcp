import { z } from "zod";
import { fit } from "./studio.js";
import {
  EDITOR_OPTIONS,
  type OptionNodeType,
} from "../resources/editor-options.js";
import { ToolInputError } from "../telemetry.js";
import { contrast, proofCard } from "./design-review.js";

export type Doc = Record<string, any>;
export function invalid(message: string): never {
  throw new ToolInputError("INVALID_TOOL_INPUT", message);
}
const FORBIDDEN_PATH_SEGMENTS = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);
const FORBIDDEN_TOP_FIELDS = new Set([
  "id",
  "index",
  "__proto__",
  "constructor",
  "prototype",
]);
const SCREEN_NODE_COLLECTIONS = new Set([
  "screenshots",
  "texts",
  "pills",
  "badges",
  "blobs",
  "ratings",
  "logo",
  "logos",
  "illustrations",
  "magnifiers",
  "emojis",
  "header",
]);
const LAYOUT_PROTECTED_FIELDS = new Set([
  "screens",
  "canvasWidth",
  "canvasHeight",
]);
const VIDEO_PROTECTED_FIELDS = new Set(["scenes", "theme"]);

const positive = z.number().positive();
const position = { x: z.number(), y: z.number() };
const rect = z.strictObject({ ...position, width: positive, height: positive });
const screen = z.number().int().nonnegative();
const nodeId = z.string().min(1);
const element = { screen, nodeId };

function hasValidPatchKeys(v: Record<string, unknown>): boolean {
  const keys = Object.keys(v);
  if (keys.length === 0) return false;
  for (const key of keys) {
    const segments = key.split(".");
    if (segments.some((seg) => !seg || FORBIDDEN_PATH_SEGMENTS.has(seg)))
      return false;
    if (FORBIDDEN_TOP_FIELDS.has(segments[0])) return false;
  }
  return true;
}

const fields = z
  .record(z.string(), z.unknown())
  .refine(hasValidPatchKeys, "Do not patch identity or prototype fields.");

const type = z.enum([
  "text",
  "screenshot",
  "illustration",
  "magnifier",
  "pill",
  "badge",
  "logo",
  "emoji",
  "blob",
  "rating",
  "header",
]);

const addNodeType = z.enum([
  "screen",
  "text",
  "screenshot",
  "illustration",
  "magnifier",
  "pill",
  "badge",
  "logo",
  "emoji",
  "blob",
  "rating",
  "header",
]);

const hexColor = z.string().regex(/^#[0-9a-fA-F]{3,8}$/);

const fitFields = {
  width: positive.optional(),
  height: positive.optional(),
  maxSize: positive.optional(),
  maxLines: z.number().int().min(1).max(2).default(2),
  em: positive.default(0.56),
};

export const operation = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("set_headline"),
    screen,
    nodeId: nodeId
      .optional()
      .describe(
        "Omit to edit a stacked title group. Separate the lines with a newline to keep an explicit split.",
      ),
    text: z.string().trim().min(1).max(500),
    autoFit: z.boolean().optional(),
    ...fitFields,
  }),
  z.strictObject({ action: z.literal("fit_text"), ...element, ...fitFields }),
  z.strictObject({
    action: z.literal("move_by"),
    ...element,
    dx: z.number().default(0),
    dy: z.number().default(0),
  }),
  z.strictObject({
    action: z.literal("fit_device"),
    ...element,
    display: rect,
    target: rect,
  }),
  z.strictObject({
    action: z.literal("extend_across_screens"),
    ...element,
    screens: z
      .array(screen)
      .min(2)
      .optional()
      .describe(
        "Turn one illustration or blob into a single continuous layer through all of these neighbouring screens, behind everything on them, e.g. a band through the whole set. It stays one movable element and its width is calculated. Set height on the element to flatten or stretch it. Small steps where screens meet are the intended gap between them. Omit screens to only let the element overflow where it stands.",
      ),
    enabled: z.boolean().default(true),
  }),
  z.strictObject({
    action: z.literal("replace_capture"),
    ...element,
    path: z.string().min(1),
    platform: z.enum(["ios", "android"]).optional(),
  }),
  z.strictObject({
    action: z.literal("apply_style"),
    screens: z.array(screen).min(1).optional(),
    nodeType: type,
    changes: fields,
  }),
  z.strictObject({
    action: z.literal("style_text"),
    screens: z.array(screen).min(1).optional(),
    nodeId: nodeId
      .optional()
      .describe("Omit to style every text node on the chosen screens."),
    match: z
      .string()
      .min(1)
      .optional()
      .describe("Style only this word or phrase inside the text."),
    color: z.string().min(1).optional(),
    fontSize: positive.optional(),
    fontFamily: z.string().min(1).optional(),
    fontWeight: z.number().int().min(100).max(900).optional(),
  }),
  z.strictObject({
    action: z.literal("update_node"),
    screen: screen.optional().describe("Omit only for layout headers."),
    nodeId,
    changes: fields,
  }),
  z.strictObject({
    action: z.literal("add_node"),
    screen: screen.optional(),
    nodeType: addNodeType,
    node: z
      .record(z.string(), z.unknown())
      .describe(
        "Every field has a sensible default, and an omitted id is generated. Text and pills accept text with fontSize, color, fontFamily, fontWeight instead of richContent. Illustrations accept annotationId or curatedElementId. A screenshot without a frame gets the default 3D device. A screen may contain complete screenshots, texts and illustrations arrays.",
      ),
    index: z.number().int().nonnegative().optional(),
  }),
  z.strictObject({
    action: z.literal("duplicate"),
    screen,
    nodeId: nodeId.optional().describe("Omit to duplicate the whole screen."),
    toScreen: screen.optional(),
    index: z.number().int().nonnegative().optional(),
    dx: z.number().default(0),
    dy: z.number().default(0),
  }),
  z.strictObject({
    action: z.literal("delete_node"),
    screen: screen.optional(),
    nodeId: nodeId.optional(),
  }),
  z.strictObject({
    action: z.literal("update_screen"),
    screens: z.array(screen).min(1).optional(),
    changes: fields,
  }),
  z.strictObject({
    action: z.literal("update_layout"),
    changes: fields,
  }),
  z.strictObject({
    action: z.literal("replace_color"),
    find: hexColor,
    replace: hexColor,
    screens: z.array(screen).min(1).optional(),
  }),
  z.strictObject({
    action: z.literal("set_z_order"),
    ...element,
    placement: z.enum(["front", "back", "forward", "backward"]),
  }),
  z.strictObject({
    action: z.literal("reorder_screens"),
    order: z.array(screen).min(1),
  }),
  z.strictObject({
    action: z.literal("align"),
    screen,
    nodeIds: z.array(nodeId).min(1),
    axis: z.enum(["x", "y"]),
    value: z.number().optional(),
    center: z
      .boolean()
      .optional()
      .describe(
        "Line up element centers instead of positions, e.g. value 645 centers on a 1290 px canvas.",
      ),
  }),
  z.strictObject({
    action: z.literal("distribute"),
    screen,
    nodeIds: z.array(nodeId).min(3),
    axis: z.enum(["x", "y"]),
  }),
  z.strictObject({
    action: z.literal("update_scene"),
    scene: screen,
    changes: fields,
  }),
  z.strictObject({
    action: z.literal("add_scene"),
    scene: z.record(z.string(), z.unknown()),
    index: z.number().int().nonnegative().optional(),
  }),
  z.strictObject({
    action: z.literal("delete_scene"),
    scene: screen,
  }),
  z.strictObject({
    action: z.literal("reorder_scenes"),
    order: z.array(screen).min(1),
  }),
  z.strictObject({ action: z.literal("update_theme"), changes: fields }),
  z.strictObject({ action: z.literal("update_video"), changes: fields }),
]);

export type Op = z.output<typeof operation>;

const families: Record<string, string> = {
  texts: "text",
  screenshots: "screenshot",
  illustrations: "illustration",
  magnifiers: "magnifier",
  pills: "pill",
  badges: "badge",
  logos: "logo",
  logo: "logo",
  emojis: "emoji",
  blobs: "blob",
  ratings: "rating",
  header: "header",
};

const ADD_ARRAY_FIELD: Record<string, string> = {
  text: "texts",
  screenshot: "screenshots",
  illustration: "illustrations",
  magnifier: "magnifiers",
  pill: "pills",
  badge: "badges",
  emoji: "emojis",
  blob: "blobs",
  rating: "ratings",
};

export function nodes(s: Doc) {
  return Object.entries(families).flatMap(([field, kind]) =>
    [s[field]]
      .flat()
      .filter((n) => n && typeof n === "object")
      .map((n: Doc) => ({ kind, n })),
  );
}

export function copy(n: Doc): string {
  if (typeof n.text === "string") return n.text;
  return (n.content ?? []).map(copy).join(n.type === "doc" ? "\n" : "");
}

export function resolve(s: Doc, id?: string) {
  const matches = nodes(s).filter(({ kind, n }) =>
    id ? n.id === id : kind === "text" && n.type === "title",
  );
  if (matches.length !== 1)
    invalid(
      id
        ? `Element ${id} was not found on this screen. Use an id from inspect_design.`
        : "Select one existing element by its unique nodeId.",
    );
  return matches[0];
}

function place(n: Doc) {
  if (!Number.isFinite(n.position?.x) || !Number.isFinite(n.position?.y))
    invalid("Inspect this element and set an explicit position first.");
  return n.position as { x: number; y: number };
}

function patch(target: Doc, changes: Doc) {
  for (const [key, value] of Object.entries(changes)) {
    const segments = key.split(".");
    let cursor = target as any;
    let missing = false;
    for (const [i, seg] of segments.entries()) {
      const size = Array.isArray(cursor) ? cursor.length : undefined;
      if (
        size !== undefined &&
        !(/^(0|[1-9]\d*)$/.test(seg) && Number(seg) < size)
      )
        invalid(
          `Cannot set ${key}: ${segments.slice(0, i).join(".")} has ${size} items, so ${seg} is not a valid index.`,
        );
      if (i === segments.length - 1) break;
      const next = cursor[seg];
      if (next === undefined || next === null) {
        if (value === null) {
          missing = true;
          break;
        }
        cursor[seg] = {};
      } else if (typeof next !== "object")
        invalid(`Cannot set ${key}: ${segments.slice(0, i + 1).join(".")} is a single value.`);
      cursor = cursor[seg];
    }
    if (missing) continue;
    const leaf = segments[segments.length - 1]!;
    if (value !== null) cursor[leaf] = structuredClone(value);
    else if (Array.isArray(cursor)) (cursor as Doc[]).splice(Number(leaf), 1);
    else delete cursor[leaf];
  }
}

function touches(changes: Doc, field: string) {
  return Object.entries(changes).some(
    ([key, value]) =>
      (key === field && value != null) || key.startsWith(field + "."),
  );
}

const FIELD_ALIASES: Record<string, Record<string, string>> = {
  text: { textColor: "color", content: "text", textAlign: "align" },
  pill: { textAlign: "align" },
  illustration: { color: "primaryColor", size: "scale" },
  rating: { scale: "size", color: "accentColor", text: "label", width: "size" },
  badge: { scale: "size", color: "backgroundColor", width: "size" },
  emoji: { scale: "size", text: "emoji", fontSize: "size" },
  blob: { backgroundColor: "color", scale: "width and height" },
  logo: { scale: "fontSize", size: "fontSize", color: "text element" },
  screenshot: { width: "scale", size: "scale", device: "model3D" },
  magnifier: { targetNodeId: "screenshotId", width: "spotlightWidth" },
  screen: { background: "backgroundColor" },
  layout: { background: "backgroundColor" },
};

const EXTRA_FIELDS: Record<string, string[]> = {
  text: ["text", "color", "fontSize", "fontFamily", "fontWeight"],
  pill: ["text", "color", "fontFamily", "fontWeight"],
  screenshot: ["type", "filename", "imageUrl"],
  illustration: ["annotationId", "curatedElementId"],
  layout: [
    "template",
    "platform",
    "backgroundColor",
    "backgroundGradient",
    "colorRefs",
    "panoramaBackground",
    "themeColors",
    "themePaletteOptions",
    "themePaletteMode",
    "orientation",
    "screenshotGap",
    "phoneFormatImagesOnly",
    "layerGroups",
    "headers",
    "v2Backdrop",
    "socialCampaign",
  ],
  header: ["id", "position", "width", "height", "backgroundColor", "zIndex"],
};

function unknownFields(kind: string, source: Doc, warnings: Set<string>) {
  const options = EDITOR_OPTIONS[kind as OptionNodeType];
  const known = [
    ...Object.keys(kind === "layout" ? {} : (options?.fields ?? {})),
    ...Object.keys(options?.internal ?? {}),
    ...(EXTRA_FIELDS[kind] ?? []),
  ];
  for (const key of Object.keys(source)) {
    const head = key.split(".")[0]!;
    if (known.includes(head)) continue;
    const near =
      FIELD_ALIASES[kind]?.[head] ??
      known.find((field) => field.toLowerCase() === head.toLowerCase());
    warnings.add(
      `${kind} has no field "${head}", so it changes nothing.${near ? ` Use "${near}".` : ` Call editor_catalog with mode options and nodeType ${options ? kind : "screen"} for valid fields.`}`,
    );
  }
}

const VIDEO_FIELDS = {
  scene: {
    fields:
      "id type content duration label motion choreography transition animationSpeed kenBurns atmosphere background presenter drawings illustrations textOverlays devices lockedElements hiddenElements hidden",
    aliases: {
      durationInFrames: "duration (seconds)",
      durationSeconds: "duration (seconds)",
      title: "content.title",
      headline: "content.headline",
      subtitle: "content.subtitle",
      screenshotIndex: "content.screenshotIndex",
    } as Record<string, string>,
  },
  theme: {
    fields:
      "colors typography ambient backgroundGradient backgroundImage deviceAppearance",
    aliases: {
      background: "colors.background",
      backgroundColor: "colors.background",
      primary: "colors.primary",
      accent: "colors.secondary",
      text: "colors.text",
      fontFamily: "typography.fontFamily",
    } as Record<string, string>,
  },
  video: {
    fields:
      "duration audio audioClips audioDesign deviceModelId phoneId previewFormat screenshotPaths thumbnail",
    aliases: { format: "previewFormat", music: "audio" } as Record<string, string>,
  },
};

function unknownVideoFields(
  kind: keyof typeof VIDEO_FIELDS,
  source: Doc,
  warnings: Set<string>,
) {
  const { fields, aliases } = VIDEO_FIELDS[kind];
  const known = fields.split(" ");
  for (const key of Object.keys(source)) {
    const head = key.split(".")[0]!;
    if (known.includes(head)) continue;
    warnings.add(
      `${kind} has no field "${head}", so it changes nothing. ${aliases[head] ? `Use ${aliases[head]}.` : `Valid fields: ${known.join(", ")}.`}`,
    );
  }
}

function unlinkColors(target: Doc, changes: Doc) {
  if (!target.colorRefs || "colorRefs" in changes) return;
  for (const key of Object.keys(changes)) {
    if (!(key in target.colorRefs)) continue;
    target.colorRefs = { ...target.colorRefs };
    delete target.colorRefs[key];
  }
}

function patchBackground(target: Doc, changes: Doc) {
  patch(target, changes);
  unlinkColors(target, changes);
  if (target.backgroundImage) target.backgroundImage.url ??= "";
  if (target.panoramaBackground) target.panoramaBackground.imageUrl ??= "";
}

function replaceText(n: Doc, text: string, warnings: Set<string>) {
  const doc = n.richContent;
  const paragraphs: Doc[] = doc?.content ?? [];
  const runs = paragraphs.flatMap((p) =>
    (p.content ?? []).filter((r: Doc) => r.type === "text"),
  );
  const weight = new Map<string, number>();
  for (const r of runs) {
    const key = JSON.stringify(r.marks ?? []);
    weight.set(key, (weight.get(key) ?? 0) + r.text.length);
  }
  const main = [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "[]";
  const accents = runs
    .filter((r) => JSON.stringify(r.marks ?? []) !== main && r.text.trim())
    .map((r) => ({ text: r.text.trim() as string, marks: r.marks }));
  for (const accent of accents)
    if (!text.includes(accent.text))
      warnings.add(
        `The emphasis on "${accent.text}" in ${n.id} was dropped because the new text does not contain it. Use style_text with match to emphasize another word.`,
      );
  const run = (value: string, marks: unknown): Doc[] =>
    value
      ? [
          {
            type: "text",
            text: value,
            ...((marks as Doc[])?.length
              ? { marks: structuredClone(marks) }
              : {}),
          },
        ]
      : [];
  n.richContent = {
    type: "doc",
    ...doc,
    content: text.split("\n").map((line, i) => {
      const { content: _content, ...paragraph } = paragraphs[i] ??
        paragraphs[0] ?? { type: "paragraph" };
      let parts = run(line, JSON.parse(main));
      for (const accent of accents)
        parts = parts.flatMap((part) => {
          if (JSON.stringify(part.marks ?? []) !== main) return [part];
          const at = part.text.indexOf(accent.text);
          if (at < 0) return [part];
          return [
            ...run(part.text.slice(0, at), part.marks),
            ...run(accent.text, accent.marks),
            ...run(part.text.slice(at + accent.text.length), part.marks),
          ];
        });
      return { ...paragraph, content: parts };
    }),
  };
}

interface DeviceModel {
  finish: string;
  size: [width: number, height: number];
  frame?: Doc;
  platform?: "ios" | "android";
}
const DEVICE_MODELS: Record<string, DeviceModel> = {
  "iphone-17-pro": { finish: "black", size: [388, 800], platform: "ios" },
  "iphone-duo": { finish: "duo-night-sky", size: [1114, 793], platform: "ios" },
  "google-pixel-10-pro": {
    finish: "pixel-obsidian",
    size: [372, 784],
    platform: "android",
  },
  "ipad-pro": { finish: "black", size: [551, 716], frame: { tabletId: "ipad" } },
  "macbook-pro-14": {
    finish: "silver",
    size: [524, 366],
    frame: { desktopId: "macbook-pro-16" },
  },
  "apple-watch": {
    finish: "black",
    size: [464, 800],
    frame: { watchId: "apple-watch-46" },
  },
  "apple-watch-ultra": {
    finish: "silver",
    size: [490, 800],
    frame: { watchId: "apple-watch-46" },
  },
};

export function modelFit(modelId?: string): number {
  const [width, height] = DEVICE_MODELS[modelId ?? ""]?.size ?? [388, 800];
  return modelId === "google-pixel-10-pro"
    ? 1
    : Math.min(388 / width, 800 / height);
}

export function modelPlatform(modelId?: string) {
  return DEVICE_MODELS[modelId ?? ""]?.platform;
}

function completeModel(shot: Doc, previous?: Doc) {
  if (!shot.model3D?.modelId) return;
  const model: Doc = (shot.model3D = { ...shot.model3D });
  const known = DEVICE_MODELS[model.modelId];
  if (known && previous?.modelId !== model.modelId && previous?.finish === model.finish)
    model.finish = known.finish;
  if (known) model.finish ??= known.finish;
  for (const axis of ["rotationX", "rotationY", "rotationZ"]) model[axis] ??= 0;
  if (!known) return;
  for (const field of ["tabletId", "desktopId", "watchId", "tvId"])
    if (!known.frame?.[field]) delete shot[field];
    else shot[field] ??= known.frame[field];
}

const SCREEN_GAP = 60;
const MAX_VECTOR_WIDTH = 2700;

function isVector(n: Doc): boolean {
  return Boolean(
    n.annotationId || n.curatedElementId || /\.svg(\?|$)/i.test(n.path ?? ""),
  );
}

function limitVectorWidth(n: Doc) {
  if (!isVector(n) || !(n.width > MAX_VECTOR_WIDTH)) return;
  const ratio = n.width / MAX_VECTOR_WIDTH;
  n.width = MAX_VECTOR_WIDTH;
  if (n.height) n.height = Math.round((n.height / ratio) * 100) / 100;
  n.scale = Math.round((n.scale ?? 1) * ratio * 10000) / 10000;
}

function isHandheld(n: Doc): boolean {
  return typeof n.variant3D === "string" && n.variant3D.startsWith("handheld");
}

function spanScreens(
  doc: Doc,
  n: Doc,
  kind: string,
  owner: number,
  screens: number[],
) {
  if (kind !== "illustration" && kind !== "blob")
    invalid(
      `Only illustrations and blobs can run through several screens as one layer. Omit screens to let this ${kind} overflow.`,
    );
  const first = Math.min(...screens);
  const last = Math.max(...screens);
  const stride: number =
    doc.canvasWidth + (doc.screenshotGap === false ? 0 : SCREEN_GAP);
  const drawn = kind === "illustration" && isVector(n);
  const width = Math.round(
    ((last - first) * stride + doc.canvasWidth) * (drawn ? 1.08 : 1),
  );
  const center = Math.round(
    ((first + last) / 2 - owner) * stride + doc.canvasWidth / 2,
  );
  const position = place(n);
  if (kind === "blob") {
    position.x = Math.round(center - width / 2);
  } else {
    if (n.height) n.height = Math.round(n.height * (n.scale ?? 1));
    else if (drawn) n.height = Math.round(doc.canvasHeight * 0.3);
    n.scale = 1;
    position.x = center;
  }
  n.width = width;
  if (drawn) limitVectorWidth(n);
  n.overflow = true;
  const others = (doc.screens as Doc[])
    .flatMap((s) => nodes(s))
    .map((item) => item.n)
    .filter((item) => item !== n && Number.isFinite(item.zIndex));
  const lowest = Math.min(...others.map((item) => item.zIndex));
  if (lowest < 2) for (const item of others) item.zIndex += 2 - lowest;
  n.zIndex = 1;
}

function overflowReach(
  doc: Doc,
  kind: string,
  n: Doc,
): [number, number] | undefined {
  const x = n.position?.x;
  let half: number;
  if (kind === "screenshot" || kind === "magnifier") half = doc.canvasWidth * 1.25;
  else if (kind === "illustration" && n.width > 0)
    half =
      (Math.hypot(n.width, n.height ?? n.width) * Math.abs(n.scale ?? 1)) / 2;
  else return undefined;
  if (!Number.isFinite(x) || !(doc.canvasWidth > 0)) return undefined;
  const stride =
    doc.canvasWidth + (doc.screenshotGap === false ? 0 : SCREEN_GAP);
  return [
    Math.min(0, Math.floor((x - half) / stride)),
    Math.max(0, Math.floor((x + half) / stride)),
  ];
}

const CENTERED = new Set([
  "screenshot",
  "illustration",
  "magnifier",
  "badge",
  "emoji",
]);

function ratingWidth(n: Doc): number {
  return n.size * (n.presentation ? 2.4 : 1.26);
}

function extent(kind: string, n: Doc, axis: "x" | "y"): number | undefined {
  if (CENTERED.has(kind)) return 0;
  if (axis === "y") return n.height;
  return kind === "rating" ? ratingWidth(n) : n.width;
}

function patchNode(
  kind: string,
  n: Doc,
  changes: Doc,
  warnings: Set<string>,
) {
  const next = { ...changes };
  if ((kind === "text" || kind === "pill") && !("richContent" in next)) {
    const style = textStyle(next);
    for (const key of Object.keys(style))
      if (kind === "text" || key !== "fontSize") delete next[key];
    if (typeof next.text === "string") {
      replaceText(n, next.text, warnings);
      delete next.text;
    }
    if (Object.keys(style).length) styleText(n, style);
    if (kind === "pill" && typeof next.textColor === "string")
      styleText(n, { color: next.textColor });
  }
  if (kind === "screenshot") {
    if ("path" in next && !("iosPath" in next) && !("androidPath" in next)) {
      next.iosPath = null;
      next.androidPath = null;
    }
    if (
      typeof next.variant3D === "string" &&
      !Object.keys(next).some((key) => key.split(".")[0] === "model3D")
    )
      next.model3D = null;
    if (next.model3D && typeof next.model3D === "object" && n.model3D)
      next.model3D = {
        ...n.model3D,
        ...(next.model3D.modelId && next.model3D.modelId !== n.model3D.modelId
          ? { finish: undefined, devicesByPlatform: undefined }
          : {}),
        ...next.model3D,
      };
    if (isHandheld(next) && !("overflow" in next)) next.overflow = true;
  }
  const model = kind === "screenshot" ? structuredClone(n.model3D) : undefined;
  if (kind === "magnifier") {
    if (touches(next, "shadow") && next.shadowEnabled === undefined)
      next.shadowEnabled = true;
    if (next.presentation === "perspective" && next.rotation === undefined)
      next.rotation = 0;
  }
  patch(n, next);
  if (kind === "screenshot" && touches(next, "model3D")) {
    completeModel(n, model);
    if (model && !("scale" in next) && Number.isFinite(n.scale))
      n.scale =
        Math.round(
          ((n.scale * modelFit(n.model3D?.modelId)) / modelFit(model.modelId)) *
            1000,
        ) / 1000;
  }
  if (kind === "illustration" && "width" in next) limitVectorWidth(n);
  if (kind === "pill" && next.backgroundColor && !("minSurfaceContrast" in next))
    n.minSurfaceContrast = 1;
  unlinkColors(n, next);
  if (touches(next, "shadow")) completeShadow(n);
}

const TEXT_STYLE: Record<string, string> = {
  color: "defaultColor",
  fontSize: "defaultFontSize",
  fontFamily: "defaultFontFamily",
  fontWeight: "defaultFontWeight",
};

function textStyle(source: Doc): Doc {
  return Object.fromEntries(
    Object.keys(TEXT_STYLE)
      .filter((key) => source[key] !== undefined)
      .map((key) => [key, source[key]]),
  );
}

function richText(text: string, style: Doc): Doc {
  return {
    type: "doc",
    attrs: Object.fromEntries(
      Object.entries(style).map(([key, value]) => [TEXT_STYLE[key], value]),
    ),
    content: text.split("\n").map((line) => ({
      type: "paragraph",
      content: line ? [{ type: "text", text: line }] : [],
    })),
  };
}

function styledRun(run: Doc, style: Doc): Doc {
  const marks: Doc[] = structuredClone(run.marks ?? []);
  let mark = marks.find((m) => m.type === "textStyle");
  if (!mark) marks.push((mark = { type: "textStyle" }));
  mark.attrs = { ...mark.attrs, ...style };
  if (style.color !== undefined) {
    delete mark.attrs.colorRef;
    delete mark.attrs.gradient;
  }
  return { ...run, marks };
}

function styleText(n: Doc, style: Doc, match?: string) {
  const doc = n.richContent;
  if (!Array.isArray(doc?.content)) invalid("Expected a rich text element.");
  if (match === undefined) {
    const attrs: Doc = (doc.attrs = { ...doc.attrs });
    const ratio = style.fontSize / attrs.defaultFontSize;
    for (const [key, value] of Object.entries(style))
      attrs[TEXT_STYLE[key]!] = value;
    if (style.color !== undefined) {
      delete attrs.defaultColorRef;
      delete attrs.defaultGradient;
    }
    for (const p of doc.content as Doc[])
      for (const run of p.content ?? [])
        for (const m of run.marks ?? []) {
          if (m.type !== "textStyle" || !m.attrs) continue;
          for (const [key, value] of Object.entries(style)) {
            if (m.attrs[key] == null) continue;
            m.attrs[key] =
              key === "fontSize" && Number.isFinite(ratio)
                ? Math.round(Number(m.attrs.fontSize) * ratio) || value
                : value;
          }
          if (style.color !== undefined) {
            delete m.attrs.colorRef;
            delete m.attrs.gradient;
          }
        }
    return true;
  }
  let found = false;
  for (const p of doc.content as Doc[])
    p.content = (p.content ?? []).flatMap((run: Doc) => {
      if (run.type !== "text" || !run.text.includes(match)) return [run];
      found = true;
      const parts: string[] = run.text.split(match);
      return parts.flatMap((part, i) => [
        ...(i ? [styledRun({ ...run, text: match }, style)] : []),
        ...(part ? [{ ...run, text: part }] : []),
      ]);
    });
  return found;
}

function completeShadow(n: Doc) {
  if (n.shadow && typeof n.shadow === "object")
    n.shadow = {
      color: "#000000",
      blur: 4,
      offsetX: 0,
      offsetY: 4,
      ...n.shadow,
    };
}

function designFont(doc: Doc): string | undefined {
  for (const field of ["texts", "pills"])
    for (const screen of doc.screens ?? [])
      for (const n of screen[field] ?? []) {
        const family = n.richContent?.attrs?.defaultFontFamily;
        if (family) return family;
      }
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function inkOn(surface: string, preferred?: string): string {
  if (!HEX_COLOR.test(surface)) return preferred ?? "#111111";
  if (preferred && HEX_COLOR.test(preferred) && contrast(preferred, surface) >= 4.5) return preferred;
  return contrast("#111111", surface) >= contrast("#FFFFFF", surface) ? "#111111" : "#FFFFFF";
}

function newNode(nodeType: string, node: Doc, doc: Doc): Doc {
  const theme: Doc = doc.themeColors ?? {};
  const w: number = doc.canvasWidth;
  const h: number = doc.canvasHeight;
  const margin = Math.round(w * 0.08);
  const n: Doc = {
    position:
      nodeType === "text" || nodeType === "pill"
        ? { x: margin, y: margin }
        : { x: Math.round(w / 2), y: Math.round(h / 2) },
    ...node,
  };
  completeShadow(n);
  if (
    (nodeType === "text" || nodeType === "pill") &&
    typeof n.text === "string" &&
    !n.richContent
  ) {
    const style = textStyle(n);
    const fontFamily = designFont(doc);
    n.richContent = richText(n.text, {
      ...(fontFamily ? { fontFamily } : {}),
      color:
        nodeType === "pill"
          ? (n.textColor ?? theme.onAccent ?? "#ffffff")
          : (theme.text ?? "#111111"),
      fontSize: Math.round(w / (nodeType === "pill" ? 26 : 11)),
      fontWeight: 700,
      ...style,
    });
    for (const key of ["text", ...Object.keys(TEXT_STYLE)]) delete n[key];
  }
  if (nodeType === "text")
    return {
      type: "body",
      align: "left",
      width: Math.round(
        Math.max(w * 0.2, w - n.position.x - Math.min(n.position.x, margin)),
      ),
      ...n,
    };
  if (nodeType === "screenshot") {
    completeModel(n);
    return { rotation: 0, ...(isHandheld(n) ? { overflow: true } : {}), ...n };
  }
  if (nodeType === "pill") {
    const refs: Doc = {
      ...(theme.accent && !n.backgroundColor
        ? { backgroundColor: "accent" }
        : {}),
      ...(theme.onAccent && !n.textColor ? { textColor: "onAccent" } : {}),
    };
    return {
      type: "pill",
      width: Math.round(w * 0.5),
      height: Math.round(w * 0.1),
      cornerRadius: Math.round(w * 0.05),
      align: "center",
      backgroundColor: theme.accent ?? "#111827",
      textColor: theme.onAccent ?? "#ffffff",
      ...(n.backgroundColor ? { minSurfaceContrast: 1 } : {}),
      ...(Object.keys(refs).length ? { colorRefs: refs } : {}),
      ...n,
    };
  }
  if (nodeType === "rating") {
    const size = n.size ?? Math.round(w * (n.presentation ? 0.29 : 0.45));
    const fontFamily = designFont(doc);
    const card = proofCard(n);
    return {
      type: "rating",
      rating: 5,
      ...(fontFamily ? { fontFamily } : {}),
      ...(card ? { labelColor: inkOn(card, theme.text) } : {}),
      ...n,
      size,
      position: node.position ?? {
        x: Math.round((w - ratingWidth({ ...n, size })) / 2),
        y: Math.round(h * (n.presentation ? 0.82 : 0.9)),
      },
    };
  }
  if (nodeType === "badge")
    return { type: "badge", size: Math.round(w * 0.4), ...n };
  if (nodeType === "emoji")
    return { type: "emoji", size: Math.round(w * 0.12), ...n };
  if (nodeType === "blob") {
    const width = n.width ?? Math.round(w * 0.6);
    const height = n.height ?? Math.round(w * 0.6);
    return {
      type: "blob",
      color: theme.accent ?? "#FFD9B0",
      ...n,
      width,
      height,
      position: node.position ?? {
        x: Math.round((w - width) / 2),
        y: Math.round((h - height) / 2),
      },
    };
  }
  if (nodeType === "magnifier") {
    const next: Doc = {
      type: "magnifier",
      overflow: true,
      scale: 1,
      cornerRadius: 42,
      borderWidth: 4,
      borderColor: "#ffffff",
      ...n,
    };
    if (touches(n, "shadow")) next.shadowEnabled ??= true;
    if (next.presentation === "perspective") next.rotation ??= 0;
    return next;
  }
  if (nodeType === "illustration") {
    const next: Doc = {
      type: "illustration",
      ...(n.width || n.height ? { scale: 1 } : {}),
      ...n,
    };
    limitVectorWidth(next);
    return next;
  }
  if (nodeType === "header") return { zIndex: 1, ...n };
  if (nodeType === "logo")
    return {
      type: "logo",
      align: "left",
      fontSize: Math.round(w / 18),
      ...n,
      position: node.position ?? { x: margin, y: margin },
    };
  return { type: nodeType, ...n };
}

function checkWordmark(kind: string, n: Doc, doc: Doc, warnings: Set<string>) {
  if (kind === "logo" && n.text && !n.path && !doc.themeColors)
    warnings.add(
      "A wordmark uses the theme's text color and this design has no theme, so it may be invisible. Use a text element, or set themeColors with update_layout.",
    );
}

function linkMagnifier(n: Doc, screen: Doc) {
  const ids: string[] = (screen.screenshots ?? []).map((shot: Doc) => shot.id);
  if (n.screenshotId === undefined) {
    if (ids.length !== 1)
      invalid(
        ids.length
          ? `Set screenshotId on the magnifier. This screen has ${ids.join(", ")}.`
          : "A magnifier enlarges part of a screenshot. Add a screenshot to this screen first.",
      );
    n.screenshotId = ids[0];
  }
  if (!n.sourceRegion)
    invalid(
      "A magnifier needs sourceRegion {x, y, width, height} as fractions from 0 to 1 of the screenshot. measure_design with kind suggest_magnifier calculates one.",
    );
}

export function newScreen(
  node: Doc,
  doc: Doc,
  warnings: Set<string>,
  keepComplete = false,
): Doc {
  const s: Doc = { screenType: 0, screenshots: [], texts: [], ...node };
  let zIndex = nextZIndex(s);
  const taken = documentIds([doc, node]);
  const complete = (kind: string, n: Doc) => {
    if (
      keepComplete &&
      n.id &&
      Number.isInteger(n.zIndex) &&
      (n.richContent || (kind !== "text" && kind !== "pill"))
    )
      return kind === "screenshot" && isHandheld(n)
        ? { overflow: true, ...n }
        : n;
    unknownFields(kind, n, warnings);
    checkWordmark(kind, n, doc, warnings);
    const next = newNode(kind, n, { ...doc, screens: [s, ...(doc.screens ?? [])] });
    if (typeof next.id !== "string" || !next.id) {
      let i = 1;
      while (taken.has(`${s.id}-${kind}-${i}`)) i++;
      next.id = `${s.id}-${kind}-${i}`;
      taken.add(next.id);
    }
    next.zIndex ??= zIndex++;
    return next;
  };
  const kinds = Object.entries(ADD_ARRAY_FIELD).sort(
    ([a], [b]) => Number(b === "blob") - Number(a === "blob"),
  );
  for (const [kind, field] of kinds)
    if (Array.isArray(s[field]))
      s[field] = s[field].map((n: Doc) => complete(kind, n));
  for (const n of s.magnifiers ?? []) linkMagnifier(n, s);
  if (s.logo) s.logo = complete("logo", s.logo);
  if (s.backgroundImage) s.backgroundImage.url ??= "";
  return s;
}

function documentIds(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const item of value) documentIds(item, into);
  else if (value && typeof value === "object")
    for (const [key, item] of Object.entries(value)) {
      if (key === "id" && typeof item === "string") into.add(item);
      else documentIds(item, into);
    }
  return into;
}

function renameIds(value: Doc, taken: Set<string>): Doc {
  const renamed = new Map<string, string>();
  for (const id of documentIds(value)) {
    let next = 2;
    const base = id.replace(/-copy(-\d+)?$/, "") + "-copy";
    let candidate = base;
    while (taken.has(candidate)) candidate = `${base}-${next++}`;
    taken.add(candidate);
    renamed.set(id, candidate);
  }
  return JSON.parse(
    JSON.stringify(value, (key, item) =>
      typeof item === "string" && (key === "id" || /Id$/.test(key))
        ? (renamed.get(item) ?? item)
        : item,
    ),
  );
}

function nextZIndex(s: Doc): number {
  let max = 0;
  for (const { n } of nodes(s)) {
    if (typeof n.zIndex === "number" && Number.isFinite(n.zIndex)) {
      max = Math.max(max, n.zIndex);
    }
  }
  return max + 1;
}

function replaceHexRecursive(
  value: unknown,
  findLower: string,
  replace: string,
): { value: unknown; count: number } {
  if (typeof value === "string") {
    if (value.toLowerCase() === findLower) return { value: replace, count: 1 };
    return { value, count: 0 };
  }
  if (Array.isArray(value)) {
    let total = 0;
    for (let i = 0; i < value.length; i++) {
      const res = replaceHexRecursive(value[i], findLower, replace);
      if (res.count > 0) {
        value[i] = res.value;
        total += res.count;
      }
    }
    return { value, count: total };
  }
  if (value && typeof value === "object") {
    let total = 0;
    const obj = value as Doc;
    for (const key of Object.keys(obj)) {
      const res = replaceHexRecursive(obj[key], findLower, replace);
      if (res.count > 0) {
        obj[key] = res.value;
        total += res.count;
      }
    }
    return { value, count: total };
  }
  return { value, count: 0 };
}

function headline(
  n: Doc,
  a: Extract<Op, { action: "set_headline" | "fit_text" }>,
  canvasWidth: number,
  warnings: Set<string>,
) {
  const doc = n.richContent;
  if (!Array.isArray(doc?.content)) invalid("Expected a rich text element.");
  const original = doc.content as Doc[];
  let lines = (a.action === "set_headline" ? a.text : copy(doc)).split("\n");
  const auto = a.action === "fit_text" || a.autoFit;
  const keepLines =
    original.length === lines.length &&
    original.length > 1 &&
    original.length <= a.maxLines &&
    original.every((p) => p.content?.length === 1);
  if (auto) {
    const width = a.width ?? n.width ?? canvasWidth;
    const max =
      a.maxSize ?? doc.attrs?.defaultFontSize ?? Math.round(canvasWidth / 10);
    if (!lines.join("").trim()) invalid("Cannot fit an empty text node.");
    const words = lines.join(" ").trim().split(/\s+/);
    if (words.length > 500) invalid("Select a shorter text block for fitting.");
    let best = 0;
    if (keepLines) {
      best = Math.min(
        max,
        (a.height ?? Infinity) / (lines.length * (n.lineHeight ?? 1.04)),
        width / (a.em * Math.max(...lines.map((l) => Array.from(l).length))),
      );
    }
    for (let i = a.maxLines === 1 ? words.length : 1; i <= words.length; i++) {
      const candidate = [
        words.slice(0, i).join(" "),
        words.slice(i).join(" "),
      ].filter(Boolean);
      if (keepLines && candidate.join("\n") !== lines.join("\n")) continue;
      const size = Math.min(
        max,
        (a.height ?? Infinity) / (candidate.length * (n.lineHeight ?? 1.04)),
        width /
          (a.em * Math.max(...candidate.map((l) => Array.from(l).length))),
      );
      if (size > best) {
        lines = candidate;
        best = size;
      }
    }
    if (!Number.isFinite(best) || best < 1)
      invalid("Text cannot fit these bounds.");
    doc.attrs = { ...doc.attrs, defaultFontSize: Math.floor(best) };
    n.width = width;
  }
  const runs = original.flatMap((p) => p.content ?? []);
  if (runs.some((r) => r.type !== "text"))
    invalid("Use update_node with richContent for inline non-text elements.");
  const styles = new Set(runs.map((r) => JSON.stringify(r.marks ?? [])));
  if (
    styles.size > 1 &&
    ((auto && !keepLines) ||
      original.length !== lines.length ||
      original.some((p) => p.content?.length > 1))
  ) {
    if (auto && !keepLines)
      for (const r of runs)
        for (const m of r.marks ?? [])
          if (m.attrs?.fontSize != null) delete m.attrs.fontSize;
    replaceText(n, lines.join("\n"), warnings);
    return;
  }
  doc.content = lines.map((text, i) => {
    const p = original[i] ?? original[0] ?? { type: "paragraph" };
    const run = structuredClone(p.content?.[0] ?? runs[0] ?? { type: "text" });
    if (auto)
      for (const m of run.marks ?? [])
        if (m.attrs?.fontSize != null)
          m.attrs.fontSize = doc.attrs.defaultFontSize;
    return { ...p, content: text ? [{ ...run, text }] : [] };
  });
}

export function titleGroup(s: Doc, canvasWidth: number): Doc[] {
  const titles = nodes(s)
    .filter(({ kind, n }) => kind === "text" && n.type === "title")
    .map(({ n }) => n);
  if (
    titles.length < 2 ||
    titles.length > 3 ||
    titles.some(
      (n) =>
        !Number.isFinite(n.position?.y) ||
        !Number.isFinite(n.position?.x) ||
        n.rotation ||
        n.hidden ||
        n.locked ||
        n.richContent?.content?.length !== 1,
    )
  )
    return [];
  titles.sort((a, b) => a.position.y - b.position.y);
  const first = titles[0];
  for (let i = 1; i < titles.length; i++) {
    const prev = titles[i - 1],
      n = titles[i],
      gap = n.position.y - prev.position.y;
    if (
      gap <= 0 ||
      gap >
        1.9 * (prev.richContent.attrs?.defaultFontSize ?? canvasWidth / 10) ||
      Math.abs(n.position.x - first.position.x) > canvasWidth * 0.08 ||
      n.align !== first.align
    )
      return [];
  }
  return titles;
}

function splitTitle(text: string, group: Doc[]) {
  const explicit = text.split("\n").map((line) => line.trim());
  if (explicit.length === group.length && explicit.every(Boolean))
    return explicit;
  const words = text.trim().split(/\s+/);
  if (explicit.length !== 1 || words.length < group.length)
    invalid("Provide one line per stacked title or select a nodeId.");
  const lines: string[] = [];
  for (let i = 0; i < group.length - 1; i++) {
    const remaining = group.length - i;
    const ideal = Array.from(words.join(" ")).length / remaining;
    let end = 1;
    while (
      end < words.length - remaining + 1 &&
      Math.abs(Array.from(words.slice(0, end + 1).join(" ")).length - ideal) <
        Math.abs(Array.from(words.slice(0, end).join(" ")).length - ideal)
    )
      end++;
    lines.push(words.splice(0, end).join(" "));
  }
  return [...lines, words.join(" ")];
}

export interface EditDocumentOptions {
  video?: boolean;
  singleScreen?: boolean;
}

export function editDocument(
  source: Doc,
  operations: Op[],
  optionsOrVideo: boolean | EditDocumentOptions = false,
) {
  const opts: EditDocumentOptions =
    typeof optionsOrVideo === "boolean"
      ? { video: optionsOrVideo }
      : optionsOrVideo;
  const video = Boolean(opts.video);
  const singleScreen = Boolean(opts.singleScreen);
  const doc = structuredClone(source);
  const affected = new Set<number>();
  const warnings = new Set<string>();
  const touchAll = () => {
    (doc.screens ?? []).forEach((_: unknown, i: number) => affected.add(i));
  };
  const existing = (i: number) => {
    const s = doc.screens?.[i];
    if (!s)
      invalid(
        doc.screens?.length
          ? `Screen ${i} does not exist. Indexes run from 0 to ${doc.screens.length - 1}.`
          : "This design has no screens yet. Add one with add_node and nodeType screen.",
      );
    return s;
  };
  const touch = (i: number) => {
    const s = existing(i);
    affected.add(i);
    return s;
  };
  const markOverflow = (owner: number, kind: string, n: Doc) => {
    if (!n.overflow) return;
    const reach = overflowReach(doc, kind, n);
    if (!reach) return touchAll();
    for (let i = owner + reach[0]; i <= owner + reach[1]; i++)
      if (doc.screens[i]) affected.add(i);
  };

  for (const a of operations) {
    if (
      a.action === "update_scene" ||
      a.action === "add_scene" ||
      a.action === "delete_scene" ||
      a.action === "reorder_scenes" ||
      a.action === "update_theme" ||
      a.action === "update_video"
    ) {
      if (!video)
        invalid("Scene, theme, and video operations require a video design.");
      const checkScene = (index: number) => {
        if (!doc.scenes?.[index])
          invalid(
            `Scene ${index} does not exist. Indexes run from 0 to ${(doc.scenes?.length ?? 1) - 1}.`,
          );
      };
      if (a.action === "update_scene") {
        checkScene(a.scene);
        unknownVideoFields("scene", a.changes, warnings);
        patch(doc.scenes[a.scene], a.changes);
      } else if (a.action === "add_scene") {
        const sceneObj = structuredClone(a.scene);
        if (typeof sceneObj.type !== "string" || !sceneObj.type.trim())
          invalid(
            "add_scene needs a type: hook, feature, text-only, closeup, multi-phone or cta.",
          );
        unknownVideoFields("scene", sceneObj, warnings);
        const insertAt =
          a.index === undefined
            ? doc.scenes.length
            : Math.min(a.index, doc.scenes.length);
        doc.scenes.splice(insertAt, 0, sceneObj);
      } else if (a.action === "delete_scene") {
        checkScene(a.scene);
        if (doc.scenes.length <= 1)
          invalid("A video must keep at least one scene.");
        doc.scenes.splice(a.scene, 1);
      } else if (a.action === "reorder_scenes") {
        if (
          a.order.length !== doc.scenes.length ||
          new Set(a.order).size !== a.order.length ||
          a.order.some((idx) => !doc.scenes[idx])
        )
          invalid("Supply every scene index exactly once.");
        doc.scenes = a.order.map((idx) => doc.scenes[idx]);
      } else if (a.action === "update_theme") {
        unknownVideoFields("theme", a.changes, warnings);
        patch((doc.theme ??= {}), a.changes);
      } else {
        for (const key of Object.keys(a.changes)) {
          if (VIDEO_PROTECTED_FIELDS.has(key.split(".")[0]!))
            invalid(`Use dedicated scene/theme operations instead of updating ${key}.`);
        }
        unknownVideoFields("video", a.changes, warnings);
        patch(doc, a.changes);
      }
      continue;
    }

    if (video)
      invalid(
        "Use update_scene, add_scene, delete_scene, reorder_scenes, update_theme, or update_video for video.",
      );

    if (a.action === "update_layout") {
      for (const key of Object.keys(a.changes)) {
        if (LAYOUT_PROTECTED_FIELDS.has(key.split(".")[0]!))
          invalid(
            key.startsWith("screens")
              ? "Use the screen and element actions instead of overwriting screens."
              : "The canvas size is fixed by the device or format. Open another device or format instead.",
          );
      }
      unknownFields("layout", a.changes, warnings);
      patchBackground(doc, a.changes);
      if (
        ["backgroundColor", "backgroundGradient"].some(
          (key) => a.changes[key] != null,
        )
      ) {
        const own = doc.screens.flatMap((s: Doc, i: number) =>
          s.backgroundColor || s.backgroundGradient || s.backgroundImage
            ? [i]
            : [],
        );
        if (own.length)
          warnings.add(
            `Screens ${own.join(", ")} have their own background, which covers the layout background. Use update_screen to change them.`,
          );
      }
      touchAll();
      continue;
    }

    if (a.action === "update_screen") {
      for (const key of Object.keys(a.changes)) {
        if (SCREEN_NODE_COLLECTIONS.has(key.split(".")[0]!))
          invalid(
            `Use add_node, update_node, or delete_node instead of patching ${key} on a screen.`,
          );
      }
      const targets =
        a.screens ?? doc.screens.map((_: unknown, idx: number) => idx);
      unknownFields("screen", a.changes, warnings);
      for (const idx of targets) {
        const s = touch(idx);
        patchBackground(s, a.changes);
        const cover = s.backgroundImage
          ? "backgroundImage"
          : a.changes.backgroundGradient == null && s.backgroundGradient
            ? "backgroundGradient"
            : undefined;
        if (s.backgroundImage?.storagePath && touches(a.changes, "backgroundImage")) {
          const pictures = (doc.screens as Doc[]).flatMap((other, i) =>
            other.backgroundImage?.storagePath ? [i] : [],
          );
          if (pictures.length > 1)
            warnings.add(
              `Screens ${pictures.join(", ")} each have their own full picture. Separate pictures do not connect, and anything drawn in them cannot be moved. Prefer a plain background, one illustration per drawing and extend_across_screens with screens for a shape that runs through the set.`,
            );
        }
        if (cover && a.changes.backgroundColor != null && !(cover in a.changes))
          warnings.add(
            `Screen ${idx} still has a ${cover}, which covers backgroundColor. Set ${cover} to null to show the color.`,
          );
      }
      continue;
    }

    if (a.action === "replace_color") {
      const findLower = a.find.toLowerCase();
      const replace =
        a.replace.length === 4
          ? "#" + [...a.replace.slice(1)].map((c) => c + c).join("")
          : a.replace;
      let replacements = 0;
      if (a.screens) {
        for (const idx of a.screens) {
          const s = touch(idx);
          const res = replaceHexRecursive(s, findLower, replace);
          replacements += res.count;
        }
      } else {
        for (const key of Object.keys(doc)) {
          if (key === "screens") continue;
          const res = replaceHexRecursive(doc[key], findLower, replace);
          replacements += res.count;
        }
        for (let idx = 0; idx < doc.screens.length; idx++) {
          const res = replaceHexRecursive(
            doc.screens[idx],
            findLower,
            replace,
          );
          if (res.count > 0) {
            affected.add(idx);
            replacements += res.count;
          }
        }
        if (replacements > 0) touchAll();
      }
      if (replacements === 0)
        invalid(`Color ${a.find} was not found in the target scope.`);
      continue;
    }

    if (a.action === "add_node") {
      const nodeObj: Doc =
        a.nodeType === "screen"
          ? structuredClone(a.node as Doc)
          : newNode(a.nodeType, structuredClone(a.node), doc);
      if (nodeObj.id === undefined) {
        const taken = documentIds(doc);
        let i = 1;
        while (taken.has(`${a.nodeType}-${i}`)) i++;
        nodeObj.id = `${a.nodeType}-${i}`;
      }
      if (typeof nodeObj.id !== "string" || !nodeObj.id.trim())
        invalid("A node id must be a non-empty string. Omit it to get one.");
      if (a.nodeType === "screen") {
        if (singleScreen)
          invalid("Social graphics layouts must contain exactly one screen.");
        if (doc.screens.some((s: Doc) => s.id === nodeObj.id))
          invalid(`A screen with id ${nodeObj.id} already exists.`);
        unknownFields("screen", nodeObj, warnings);
        const insertAt =
          a.index === undefined
            ? doc.screens.length
            : Math.min(a.index, doc.screens.length);
        doc.screens.splice(insertAt, 0, newScreen(nodeObj, doc, warnings));
        doc.screens.forEach((s: Doc, idx: number) => {
          s.index = idx;
        });
        if (insertAt === doc.screens.length - 1) affected.add(insertAt);
        else touchAll();
        continue;
      }
      unknownFields(a.nodeType, a.node, warnings);
      checkWordmark(a.nodeType, a.node, doc, warnings);
      if (a.nodeType === "header") {
        doc.headers ??= [];
        if (doc.headers.some((h: Doc) => h.id === nodeObj.id))
          invalid(`Duplicate header id: ${nodeObj.id}`);
        const insertAt =
          a.index === undefined
            ? doc.headers.length
            : Math.min(a.index, doc.headers.length);
        doc.headers.splice(insertAt, 0, nodeObj);
        touchAll();
        continue;
      }
      if (a.screen === undefined)
        invalid(`add_node with nodeType ${a.nodeType} requires a screen index.`);
      const s = touch(a.screen);
      if (nodes(s).some(({ n }) => n.id === nodeObj.id))
        invalid(`Duplicate node id on screen ${a.screen}: ${nodeObj.id}`);
      if (nodeObj.zIndex === undefined) nodeObj.zIndex = nextZIndex(s);
      if (a.nodeType === "magnifier") linkMagnifier(nodeObj, s);
      if (a.nodeType === "logo") {
        if (Array.isArray(s.logos)) {
          const insertAt =
            a.index === undefined
              ? s.logos.length
              : Math.min(a.index, s.logos.length);
          s.logos.splice(insertAt, 0, nodeObj);
        } else if (s.logo) {
          invalid("Screen already has a logo; update or delete it first.");
        } else {
          s.logo = nodeObj;
        }
      } else {
        const field = ADD_ARRAY_FIELD[a.nodeType];
        if (!field) invalid(`Unsupported nodeType: ${a.nodeType}`);
        s[field] ??= [];
        const insertAt =
          a.index === undefined
            ? s[field].length
            : Math.min(a.index, s[field].length);
        s[field].splice(insertAt, 0, nodeObj);
      }
      markOverflow(a.screen, a.nodeType, nodeObj);
      continue;
    }

    if (a.action === "duplicate") {
      const source = touch(a.screen);
      const taken = documentIds(doc);
      if (!a.nodeId) {
        if (singleScreen)
          invalid("Social graphics layouts must contain exactly one screen.");
        const at = Math.min(a.index ?? a.screen + 1, doc.screens.length);
        doc.screens.splice(at, 0, renameIds(source, taken));
        doc.screens.forEach((s: Doc, idx: number) => {
          s.index = idx;
        });
        affected.clear();
        touchAll();
        continue;
      }
      const { kind, n } = resolve(source, a.nodeId);
      const field = ADD_ARRAY_FIELD[kind];
      if (!field) invalid(`Use add_node to add another ${kind}.`);
      const destination = touch(a.toScreen ?? a.screen);
      const node = renameIds(n, taken);
      const p = place(node);
      p.x += a.dx;
      p.y += a.dy;
      node.zIndex = nextZIndex(destination);
      (destination[field] ??= []).push(node);
      markOverflow(a.toScreen ?? a.screen, kind, node);
      continue;
    }

    if (a.action === "delete_node") {
      if (a.screen === undefined) {
        if (!a.nodeId)
          invalid("Provide screen and/or nodeId for delete_node.");
        const headers: Doc[] = Array.isArray(doc.headers) ? doc.headers : [];
        const idx = headers.findIndex((h) => h.id === a.nodeId);
        if (idx === -1) invalid(`Header ${a.nodeId} not found.`);
        headers.splice(idx, 1);
        touchAll();
        continue;
      }
      const s = touch(a.screen);
      if (!a.nodeId) {
        if (singleScreen)
          invalid("A social graphic always has exactly one screen.");
        doc.screens.splice(a.screen, 1);
        doc.screens.forEach((sc: Doc, idx: number) => {
          sc.index = idx;
        });
        affected.clear();
        touchAll();
        continue;
      }
      let removed = false;
      for (const field of Object.keys(families)) {
        const val = s[field];
        if (Array.isArray(val)) {
          const idx = val.findIndex((n: Doc) => n && n.id === a.nodeId);
          if (idx !== -1) {
            markOverflow(a.screen, families[field], val[idx]);
            val.splice(idx, 1);
            removed = true;
            break;
          }
        } else if (val && typeof val === "object" && val.id === a.nodeId) {
          markOverflow(a.screen, families[field], val);
          delete s[field];
          removed = true;
          break;
        }
      }
      if (!removed)
        invalid(`Element ${a.nodeId} was not found on screen ${a.screen}.`);
      continue;
    }

    if (a.action === "reorder_screens") {
      if (
        a.order.length !== doc.screens.length ||
        new Set(a.order).size !== a.order.length
      )
        invalid("Supply every screen index exactly once.");
      doc.screens = a.order.map((i, index) => ({ ...touch(i), index }));
      continue;
    }

    if (a.action === "apply_style") {
      let count = 0;
      for (const i of a.screens ??
        doc.screens.map((_: unknown, i: number) => i)) {
        existing(i);
        for (const { kind, n } of nodes(doc.screens[i]))
          if (kind === a.nodeType) {
            affected.add(i);
            markOverflow(i, kind, n);
            patchNode(kind, n, a.changes, warnings);
            markOverflow(i, kind, n);
            count++;
          }
      }
      if (!count) invalid(`No ${a.nodeType} elements on these screens.`);
      unknownFields(a.nodeType, a.changes, warnings);
      continue;
    }

    if (a.action === "style_text") {
      const style = textStyle(a);
      if (!Object.keys(style).length)
        invalid("Set at least one of color, fontSize, fontFamily, fontWeight.");
      let count = 0;
      for (const i of a.screens ??
        doc.screens.map((_: unknown, i: number) => i)) {
        existing(i);
        for (const { kind, n } of nodes(doc.screens[i])) {
          if (a.nodeId ? n.id !== a.nodeId : kind !== "text") continue;
          if (!styleText(n, style, a.match)) continue;
          affected.add(i);
          markOverflow(i, kind, n);
          count++;
        }
      }
      if (!count)
        invalid(
          a.match
            ? `No text contains "${a.match}" within one style run.`
            : "No matching text elements.",
        );
      continue;
    }

    if (a.action === "update_node" && a.screen === undefined) {
      const header = (doc.headers ?? []).find((h: Doc) => h.id === a.nodeId);
      if (!header)
        invalid("Provide the screen index of this element. Only layout headers omit it.");
      unknownFields("header", a.changes, warnings);
      patch(header, a.changes);
      touchAll();
      continue;
    }

    const owner = a.screen!;
    const s = touch(owner);
    if (a.action === "set_z_order") {
      const target = resolve(s, a.nodeId);
      const all = nodes(s).map(({ n }) => n);
      all.sort((x, y) => (x.zIndex ?? 0) - (y.zIndex ?? 0));
      const idx = all.indexOf(target.n);
      if (idx === -1) invalid("Element not found on screen.");
      all.splice(idx, 1);
      if (a.placement === "front") all.push(target.n);
      else if (a.placement === "back") all.unshift(target.n);
      else if (a.placement === "forward")
        all.splice(Math.min(all.length, idx + 1), 0, target.n);
      else all.splice(Math.max(0, idx - 1), 0, target.n);
      all.forEach((item, pos) => {
        item.zIndex = pos + 1;
      });
      continue;
    }

    if (a.action === "align" || a.action === "distribute") {
      if (new Set(a.nodeIds).size !== a.nodeIds.length)
        invalid("Choose distinct elements.");
      const items = a.nodeIds.map((id) => {
        const { kind, n } = resolve(s, id);
        markOverflow(owner, kind, n);
        return { kind, n, point: place(n) };
      });
      const p = items.map(({ point }) => point);
      const axis = a.axis;
      if (a.action === "align") {
        if (a.value === undefined && items.length < 2)
          invalid("Align needs two elements or a value.");
        const mixed =
          new Set(items.map(({ kind }) => CENTERED.has(kind))).size > 1;
        if (a.center ?? (mixed && axis === "x")) {
          const offsets = items.map(({ kind, n }) => {
            const size = extent(kind, n, axis);
            if (size === undefined)
              invalid(
                `The ${axis === "x" ? "width" : "height"} of ${n.id} is unknown. Set its position with update_node.`,
              );
            return size / 2;
          });
          const value = a.value ?? p[0][axis] + offsets[0]!;
          p.forEach((point, i) => (point[axis] = value - offsets[i]!));
        } else {
          const value = a.value ?? p[0][axis];
          for (const point of p) point[axis] = value;
        }
      } else {
        p.sort((x, y) => x[axis] - y[axis]);
        const first = p[0][axis],
          step = (p.at(-1)![axis] - first) / (p.length - 1);
        p.forEach((point, i) => (point[axis] = first + step * i));
      }
      continue;
    }

    if (a.action === "set_headline" && !a.nodeId) {
      const group = titleGroup(s, doc.canvasWidth);
      if (group.length) {
        const lines = splitTitle(a.text, group);
        group.forEach((n, i) => {
          markOverflow(owner, "text", n);
          headline(
            n,
            { ...a, text: lines[i], maxLines: 1 },
            doc.canvasWidth,
            warnings,
          );
        });
        continue;
      }
    }

    const { kind, n } = resolve(s, a.nodeId);
    markOverflow(owner, kind, n);
    switch (a.action) {
      case "set_headline":
      case "fit_text":
        if (kind !== "text") invalid("Select a text node.");
        headline(n, a, doc.canvasWidth, warnings);
        break;
      case "move_by": {
        const p = place(n);
        p.x += a.dx;
        p.y += a.dy;
        break;
      }
      case "fit_device":
        if (kind !== "screenshot") invalid("Select a screenshot.");
        Object.assign(n, fit(a.display, a.target, place(n), n.scale ?? 1));
        break;
      case "extend_across_screens":
        if (a.screens) {
          if (!a.enabled) invalid("Omit screens to turn overflow off.");
          a.screens.forEach(existing);
          spanScreens(doc, n, kind, a.screen, a.screens);
        } else n.overflow = a.enabled;
        break;
      case "replace_capture":
        if (
          kind !== "screenshot" ||
          /[:?#%\\]|^\/|(^|\/)\.\.?(\/|$)/.test(a.path)
        )
          invalid("Select a screenshot and a project-relative capture path.");
        if (a.platform) n[a.platform + "Path"] = a.path;
        else {
          n.path = a.path;
          delete n.iosPath;
          delete n.androidPath;
        }
        delete n.signedUrl;
        break;
      case "update_node":
        unknownFields(kind, a.changes, warnings);
        patchNode(kind, n, a.changes, warnings);
        break;
    }
    markOverflow(owner, kind, n);
  }
  return {
    doc,
    affected: [...affected].sort((a, b) => a - b),
    warnings: [...warnings],
  };
}
