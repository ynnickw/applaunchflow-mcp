import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import directions from "../resources/screenshot-directions.json" with { type: "json" };
import { ToolInputError } from "../telemetry.js";
import { colorMap, motifColors } from "./screenshot-motifs.js";
import { fail, ok } from "./utils.js";

// The recipes contain only geometry and styling. All copy, UI and custom
// artwork are bound by the caller. Never cache a customer's inputs here.
interface Panel {
  backgroundColor: string;
  backgroundGradient?: { colors: string[]; type: string; direction: number };
  texts: {
    role: string;
    type: string;
    position: { x: number; y: number };
    width: number;
    lineHeight: number;
    align: string;
    font: string;
    size: number;
    weight: number;
    color: string;
    lines: { length: number; color?: string; italic?: boolean }[];
  }[];
  devices: Record<string, unknown>[];
  artwork: {
    path?: string;
    slot?: string;
    motif?: string;
    required?: boolean;
    brief?: string;
    width: number;
    height?: number;
    artworkEffects?: Record<string, unknown>;
  }[];
  spotlight?: { detached: boolean };
}
interface Direction {
  galleryExample: string;
  description: string;
  template: string;
  spread?: boolean;
  panels: Panel[];
}
const catalog: Record<string, Direction> = directions;
const directionId = z
  .enum(Object.keys(directions))
  .describe(
    "Use the ID paired with galleryExample in the list returned by {}.",
  );
const asset = (folder: string) =>
  z
    .string()
    .max(1024)
    .refine(
      (s) =>
        s.startsWith(folder + "/") &&
        s === s.trim() &&
        !/[:?#%\\\x00-\x1f]/.test(s) &&
        s.split("/").every((p) => p && p !== "." && p !== ".."),
      `Use a project-relative ${folder}/ path from the asset tools, without a URL or query.`,
    );

const focus = z
  .strictObject({
    x: z.number().min(0).lt(1),
    y: z.number().min(0).lt(1),
    width: z.number().positive().max(1),
    height: z.number().positive().max(1),
  })
  .refine(
    (r) => r.x + r.width <= 1 && r.y + r.height <= 1,
    "Keep the focus rectangle inside the source image.",
  );

const panel = z.strictObject({
  panel: z
    .number()
    .int()
    .min(1)
    .max(5)
    .describe(
      "One-based panel number from the direction brief. Array order sets output order.",
    ),
  sources: z
    .array(
      asset("mobile").refine(
        (s) => !s.startsWith("mobile/android/"),
        "Use iOS phone captures.",
      ),
    )
    .max(2)
    .optional()
    .describe(
      "Project-relative iOS phone paths in device order, including detached spotlights.",
    ),
  copy: z
    .array(z.string().trim().min(1).max(500))
    .max(8)
    .optional()
    .describe(
      "One string per text block, in brief order. Use newline characters for deliberate line breaks.",
    ),
  titleScale: z
    .number()
    .min(0.7)
    .max(1.15)
    .optional()
    .describe(
      "Scale this panel's title text after checking fit, e.g. 0.9 for 10% smaller. Defaults to 1.",
    ),
  artwork: z
    .record(z.string().regex(/^[a-z][a-z0-9-]*$/), asset("illustrations"))
    .optional()
    .describe(
      "Map the brief's named artwork slots to uploaded project illustration paths.",
    ),
  focus: focus
    .optional()
    .describe(
      "For spotlight panels only. Normalized top-left x,y and width,height measured on the source capture.",
    ),
});

export const compositionSchema = z.strictObject({
  direction: directionId,
  panels: z.array(panel).min(1).max(10),
  colors: colorMap
    .optional()
    .describe(
      'Replace colors from the brief\'s palette across all panels, e.g. {"#153f30":"#153168"}.',
    ),
  titleFont: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .describe(
      "Optional title font family from list_fonts. Check weights and re-preview.",
    ),
});
type Composition = z.infer<typeof compositionSchema>;

function invalid(message: string): never {
  throw new ToolInputError("INVALID_TOOL_INPUT", message);
}

function getDirection(id: string): Direction {
  if (!Object.hasOwn(directions, id))
    invalid(
      "Unknown direction. Call compose_screenshot_layout with {} to browse.",
    );
  return catalog[id];
}

function palette(recipe: Direction) {
  const colors = new Set(JSON.stringify(recipe).match(/#[0-9a-f]{6}/gi));
  for (const panel of recipe.panels)
    for (const art of panel.artwork)
      if (art.motif)
        for (const color of motifColors(art.motif)) colors.add(color);
  return [...colors];
}

function describeDirection(id: string) {
  const recipe = getDirection(id);
  return {
    direction: id,
    galleryExample: recipe.galleryExample,
    description: recipe.description,
    palette: palette(recipe),
    ...(recipe.spread
      ? {
          spread:
            "Use panels 1 and 2 together, in order, for the continuous phone. Other panels work independently.",
        }
      : {}),
    panels: recipe.panels.map((p: Panel, i) => ({
      panel: i + 1,
      sources: p.devices.length,
      ...(p.devices.length > 1
        ? {
            sourceOrder: p.devices.map((d) => ({
              center: d.position,
              layer: d.zIndex,
            })),
          }
        : {}),
      copy: p.texts.map((t) => ({
        role: t.role,
        type: t.type,
        font: t.font,
        size: t.size,
        align: t.align,
        suggestedCharactersPerLine: t.lines.map((l) => l.length),
      })),
      artwork: p.artwork.flatMap((a) =>
        a.slot
          ? [
              {
                slot: a.slot,
                required: !!a.required,
                width: a.width,
                height: a.height ?? a.width,
                brief: a.brief,
                ...(a.motif
                  ? {
                      screenshotMotif: a.motif,
                      motifColors: motifColors(a.motif),
                    }
                  : {}),
                effects: a.artworkEffects,
              },
            ]
          : [],
      ),
      ...(p.spotlight
        ? {
            focus: p.spotlight.detached
              ? "required, isolated crop"
              : "required, over phone",
          }
        : {}),
    })),
  };
}

function composePanel(
  p: Panel,
  input: z.infer<typeof panel>,
  index: number,
  titleFont?: string,
) {
  const { sources = [], copy = [], artwork = {}, focus } = input;
  const id = `panel-${index}`;
  const label = `Output screen ${index + 1} (panel ${input.panel})`;
  if (p.devices.length !== sources.length || p.texts.length !== copy.length)
    invalid(
      `${label} needs ${p.devices.length} sources and ${p.texts.length} copy strings. Check the direction brief.`,
    );
  for (const key of Object.keys(artwork))
    if (!p.artwork.some((a) => a.slot === key))
      invalid(`${label} has no artwork slot named ${key}.`);

  const illustrations = p.artwork.flatMap((art, i) => {
    const node = { id: `${id}-art-${i}`, type: "illustration" };
    const { slot, required, brief, motif, path: bundled, ...properties } = art;
    const path = slot ? artwork[slot] : bundled;
    if (required && !path)
      invalid(
        `${label} requires artwork.${slot}. Upload an illustration or choose another panel.`,
      );
    return path ? [{ ...node, ...properties, path }] : [];
  });

  const texts = p.texts.map((t, i) => {
    const lines = copy[i].split(/\r?\n/).map((line) => line.trim());
    if (lines.length > t.lines.length || lines.some((line) => !line))
      invalid(
        `${label}, copy block ${i + 1} needs 1–${t.lines.length} non-empty lines.`,
      );
    return {
      id: `${id}-text-${i}`,
      type: t.type,
      position: t.position,
      width: t.width,
      lineHeight: t.lineHeight,
      align: t.align,
      zIndex: 30,
      overflow: false,
      richContent: {
        type: "doc",
        attrs: {
          defaultFontFamily:
            t.type === "title" && titleFont ? titleFont : t.font,
          defaultFontWeight: t.weight,
          defaultFontSize:
            t.type === "title"
              ? Math.round(t.size * (input.titleScale ?? 1))
              : t.size,
          defaultColor: t.color,
        },
        content: lines.map((text, j) => {
          const style = t.lines[j];
          const marks = [];
          if (style.color)
            marks.push({ type: "textStyle", attrs: { color: style.color } });
          if (style.italic) marks.push({ type: "italic" });
          return {
            type: "paragraph",
            content: [{ type: "text", text, marks }],
          };
        }),
      },
    };
  });

  const devices = p.devices.map((d, i) => ({
    ...d,
    id: `${id}-device-${i}`,
    path: sources[i],
  }));
  const spot = p.spotlight;
  if (Boolean(spot) !== Boolean(focus))
    invalid(
      `${label} ${spot ? "requires a focus rectangle measured on its source" : "has no spotlight, omit focus"}.`,
    );
  const magnifiers = [];
  if (spot) {
    const { detached, ...style } = spot;
    magnifiers.push({
      ...style,
      id: `${id}-focus`,
      type: "magnifier",
      screenshotId: devices[0].id,
      sourceRegion: focus,
      ...(detached ? { detachedSource: devices[0] } : {}),
    });
  }
  return {
    id,
    index,
    screenType: index,
    backgroundColor: p.backgroundColor,
    ...(p.backgroundGradient
      ? { backgroundGradient: p.backgroundGradient }
      : {}),
    texts,
    screenshots: spot?.detached ? [] : devices,
    illustrations,
    magnifiers,
  };
}

export function composeLayout(input: Composition) {
  const recipe = getDirection(input.direction);
  const colors = new Map<string, string>();
  const available = palette(recipe).map((c) => c.toLowerCase());
  for (const [key, value] of Object.entries(input.colors ?? {})) {
    if (!available.includes(key.toLowerCase()))
      invalid(`Color ${key} is absent from this direction's palette.`);
    colors.set(key.toLowerCase(), value);
  }
  // Recolor a fresh copy of the style data before inserting any user copy or paths.
  const panels: Panel[] = JSON.parse(JSON.stringify(recipe.panels), (_, v) =>
    typeof v === "string" ? (colors.get(v.toLowerCase()) ?? v) : v,
  );
  const screens = input.panels.map((binding, index) => {
    const n = binding.panel;
    if (
      recipe.spread &&
      ((n === 1 && input.panels[index + 1]?.panel !== 2) ||
        (n === 2 && input.panels[index - 1]?.panel !== 1))
    )
      invalid(
        "Panels 1 and 2 share a device. Include both in order, or use panels 3–5.",
      );
    return composePanel(panels[n - 1], binding, index, input.titleFont);
  });
  return {
    template: recipe.template,
    platform: "ios" as const,
    canvasWidth: 1290,
    canvasHeight: 2796,
    backgroundColor: screens[0].backgroundColor,
    screens,
  };
}

export const compactLayout = z.strictObject({ composition: compositionSchema });

export function registerScreenshotComposition(server: McpServer) {
  server.registerTool(
    "compose_screenshot_layout",
    {
      title: "Compose Custom App Store Screenshots",
      description:
        "Build an editable iOS phone draft from gallery art direction and your own captures, copy and optional illustration uploads. Call with {} for directions, direction alone for its panel brief, then direction and panels for a native Layout. No image generation, upload, render, save or export. Preview and save accept the same inputs under {composition: inputs} instead of resending the full layout.",
      inputSchema: compositionSchema.partial(),
    },
    async (args) => {
      try {
        if (args.panels || args.colors || args.titleFont) {
          const layout = composeLayout(compositionSchema.parse(args));
          return ok(
            { layout },
            "Unsaved iOS phone draft. Inspect preview_layout with projectId and layout before saving.",
          );
        }
        if (args.direction)
          return ok(
            describeDirection(args.direction),
            "Pick panels in story order. Match the source and copy counts. Supply required art and focus. For a built-in motif, upload_asset with fileType illustration and source {screenshotMotif, colors?}, then bind the returned path. Omit optional art when unavailable. Copy lengths guide line breaks, not hard limits.",
          );
        return ok(
          {
            directions: Object.entries(catalog).map(([direction, recipe]) => ({
              direction,
              galleryExample: recipe.galleryExample,
              description: recipe.description,
              requiredArtworkOnPanels: recipe.panels.flatMap((p: Panel, i) =>
                p.artwork.some((a) => !!a.required) ? [i + 1] : [],
              ),
            })),
          },
          "Choose an art direction for the app and call again with direction alone for its panel brief. Use the personalized picker for template browsing.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
}
