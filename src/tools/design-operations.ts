import { z } from "zod";
import { fit } from "./studio.js";
import { ToolInputError } from "../telemetry.js";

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
    action: z.literal("update_node"),
    ...element,
    changes: fields,
  }),
  z.strictObject({
    action: z.literal("add_node"),
    screen: screen.optional(),
    nodeType: addNodeType,
    node: z.record(z.string(), z.unknown()),
    index: z.number().int().nonnegative().optional(),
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
    nodeIds: z.array(nodeId).min(2),
    axis: z.enum(["x", "y"]),
    value: z.number().optional(),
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

type Op = z.output<typeof operation>;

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

function resolve(s: Doc, id?: string) {
  const matches = nodes(s).filter(({ kind, n }) =>
    id ? n.id === id : kind === "text" && n.type === "title",
  );
  if (matches.length !== 1)
    invalid("Select one existing element by its unique nodeId.");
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
    if (segments.length === 1) {
      if (value === null) delete target[key];
      else target[key] = structuredClone(value);
      continue;
    }
    let cursor: Doc = target;
    for (let i = 0; i < segments.length - 1; i++) {
      const seg = segments[i]!;
      const next = cursor[seg];
      if (next === undefined || next === null) {
        if (value === null) {
          cursor = {};
          break;
        }
        cursor[seg] = {};
      } else if (typeof next !== "object" || Array.isArray(next)) {
        invalid(`Cannot set nested path ${key}: ${seg} is not an object.`);
      }
      cursor = cursor[seg];
    }
    const leaf = segments[segments.length - 1]!;
    if (value === null) delete cursor[leaf];
    else cursor[leaf] = structuredClone(value);
  }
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
  )
    invalid("Mixed emphasis needs explicit richContent to preserve its marks.");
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
  const touchAll = () => {
    (doc.screens ?? []).forEach((_: unknown, i: number) => affected.add(i));
  };
  const touch = (i: number) => {
    const s = doc.screens?.[i];
    if (!s) invalid("Unknown screen index.");
    affected.add(i);
    return s;
  };
  const markOverflow = (n: Doc) => {
    if (n.overflow) touchAll();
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
      if (a.action === "update_scene") {
        if (!doc.scenes?.[a.scene]) invalid("Unknown scene.");
        patch(doc.scenes[a.scene], a.changes);
      } else if (a.action === "add_scene") {
        const sceneObj = structuredClone(a.scene);
        if (typeof sceneObj.type !== "string" || !sceneObj.type.trim())
          invalid("add_scene requires a scene object with a valid type.");
        const insertAt =
          a.index === undefined
            ? doc.scenes.length
            : Math.min(a.index, doc.scenes.length);
        doc.scenes.splice(insertAt, 0, sceneObj);
      } else if (a.action === "delete_scene") {
        if (!doc.scenes?.[a.scene]) invalid("Unknown scene.");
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
        patch((doc.theme ??= {}), a.changes);
      } else {
        for (const key of Object.keys(a.changes)) {
          if (VIDEO_PROTECTED_FIELDS.has(key.split(".")[0]!))
            invalid(`Use dedicated scene/theme operations instead of updating ${key}.`);
        }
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
          invalid(`Cannot directly overwrite protected layout field ${key}.`);
      }
      patch(doc, a.changes);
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
      for (const idx of targets) {
        const s = touch(idx);
        patch(s, a.changes);
      }
      continue;
    }

    if (a.action === "replace_color") {
      const findLower = a.find.toLowerCase();
      let replacements = 0;
      if (a.screens) {
        for (const idx of a.screens) {
          const s = touch(idx);
          const res = replaceHexRecursive(s, findLower, a.replace);
          replacements += res.count;
        }
      } else {
        for (const key of Object.keys(doc)) {
          if (key === "screens") continue;
          const res = replaceHexRecursive(doc[key], findLower, a.replace);
          replacements += res.count;
        }
        for (let idx = 0; idx < doc.screens.length; idx++) {
          const res = replaceHexRecursive(
            doc.screens[idx],
            findLower,
            a.replace,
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
      const nodeObj = structuredClone(a.node);
      if (typeof nodeObj.id !== "string" || !nodeObj.id.trim())
        invalid("add_node requires a non-empty string id on node.");
      if (a.nodeType === "screen") {
        if (singleScreen)
          invalid("Social graphics layouts must contain exactly one screen.");
        if (doc.screens.some((s: Doc) => s.id === nodeObj.id))
          invalid(`Duplicate screen id: ${nodeObj.id}`);
        const newScreen: Doc = {
          screenType: 0,
          screenshots: [],
          texts: [],
          ...nodeObj,
        };
        const insertAt =
          a.index === undefined
            ? doc.screens.length
            : Math.min(a.index, doc.screens.length);
        doc.screens.splice(insertAt, 0, newScreen);
        doc.screens.forEach((s: Doc, idx: number) => {
          s.index = idx;
        });
        if (insertAt === doc.screens.length - 1) affected.add(insertAt);
        else touchAll();
        continue;
      }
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
      markOverflow(nodeObj);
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
        if (singleScreen || doc.screens.length <= 1)
          invalid("Cannot delete the only remaining screen.");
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
            markOverflow(val[idx]);
            val.splice(idx, 1);
            removed = true;
            break;
          }
        } else if (val && typeof val === "object" && val.id === a.nodeId) {
          markOverflow(val);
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
        if (!doc.screens[i]) invalid("Unknown screen index.");
        for (const { kind, n } of nodes(doc.screens[i]))
          if (kind === a.nodeType) {
            affected.add(i);
            markOverflow(n);
            patch(n, a.changes);
            markOverflow(n);
            count++;
          }
      }
      if (!count) invalid("No matching elements.");
      continue;
    }

    const s = touch(a.screen);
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
      const p = a.nodeIds.map((id) => {
        const { n } = resolve(s, id);
        markOverflow(n);
        return place(n);
      });
      const axis = a.axis;
      if (a.action === "align") {
        const value = a.value ?? p[0][axis];
        for (const point of p) point[axis] = value;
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
          markOverflow(n);
          headline(n, { ...a, text: lines[i], maxLines: 1 }, doc.canvasWidth);
        });
        continue;
      }
    }

    const { kind, n } = resolve(s, a.nodeId);
    markOverflow(n);
    switch (a.action) {
      case "set_headline":
      case "fit_text":
        if (kind !== "text") invalid("Select a text node.");
        headline(n, a, doc.canvasWidth);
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
        n.overflow = a.enabled;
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
        patch(n, a.changes);
        break;
    }
    markOverflow(n);
  }
  return { doc, affected: [...affected].sort((a, b) => a - b) };
}
