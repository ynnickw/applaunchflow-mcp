import { z } from "zod";
import { fit } from "./studio.js";
import { ToolInputError } from "../telemetry.js";

export type Doc = Record<string, any>;
export function invalid(message: string): never {
  throw new ToolInputError("INVALID_TOOL_INPUT", message);
}
const positive = z.number().positive();
const position = { x: z.number(), y: z.number() };
const rect = z.strictObject({ ...position, width: positive, height: positive });
const screen = z.number().int().nonnegative();
const nodeId = z.string().min(1);
const element = { screen, nodeId };
const fields = z
  .record(z.string(), z.unknown())
  .refine(
    (v) =>
      Object.keys(v).length > 0 &&
      !Object.keys(v).some((k) =>
        ["id", "index", "__proto__", "constructor", "prototype"].includes(k),
      ),
    "Do not patch identity or prototype fields.",
  );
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
  z.strictObject({ action: z.literal("update_theme"), changes: fields }),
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
function patch(n: Doc, changes: Doc) {
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete n[key];
    else n[key] = structuredClone(value);
  }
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
export function editDocument(source: Doc, operations: Op[], video = false) {
  const doc = structuredClone(source);
  const affected = new Set<number>();
  const touch = (i: number) => {
    const s = doc.screens?.[i];
    if (!s) invalid("Unknown screen index.");
    affected.add(i);
    return s;
  };
  const markOverflow = (n: Doc) => {
    if (n.overflow)
      doc.screens.forEach((_: unknown, i: number) => affected.add(i));
  };
  for (const a of operations) {
    if (a.action === "update_scene" || a.action === "update_theme") {
      if (!video) invalid("Scene and theme patches require video.");
      if (a.action === "update_scene") {
        if (!doc.scenes?.[a.scene]) invalid("Unknown scene.");
        patch(doc.scenes[a.scene], a.changes);
      } else patch((doc.theme ??= {}), a.changes);
      continue;
    }
    if (video) invalid("Use update_scene or update_theme for video.");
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
