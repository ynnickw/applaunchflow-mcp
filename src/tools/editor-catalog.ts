import { DEVICE_FRAME_GUIDANCE } from "../resources/device-frames.js";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import editorCatalogJson from "../resources/editor-catalog.generated.json" with { type: "json" };
import { upstreamSignal } from "../request-context.js";
import { ToolInputError } from "../telemetry.js";
import { fail, ok } from "./utils.js";

interface CatalogSheet {
  id: string;
  section: string;
  title: string;
  path: string;
}

interface HandheldCatalogEntry {
  id: string;
  variant3D: string;
  mirroredVariant3D: string;
  phoneId: string;
  family: string;
  poseNumber: number;
  appearance: string;
  appearanceRank: number;
  orientation: string;
  tiltDegrees: number;
  width: number;
  height: number;
  description: string;
  finishes: string[];
  thumbnailPath: string;
  mirroredThumbnailPath: string;
}

interface DesignElementEntry {
  id: string;
  label: string;
  category: string;
  tags: string[];
  path: string;
}

interface CuratedElementEntry {
  id: string;
  label: string;
  category: string;
  keywords: string;
  path: string;
}

interface EditorCatalogData {
  formatVersion: number;
  sheets: CatalogSheet[];
  devices3d: Record<string, unknown>;
  handheldFrames: HandheldCatalogEntry[];
  designElements: DesignElementEntry[];
  curatedElements: CuratedElementEntry[];
  socialProof: Record<string, unknown>;
  spotlightsAndEffects: Record<string, unknown>;
  settingsAndBackgrounds: Record<string, unknown>;
}

const catalog = editorCatalogJson as unknown as EditorCatalogData;

const SHEET_IDS = catalog.sheets.map((s) => s.id) as [string, ...string[]];
const sheetById = new Map(catalog.sheets.map((s) => [s.id, s]));

const handheldByVariant = new Map<
  string,
  { entry: HandheldCatalogEntry; mirrored: boolean }
>();
for (const entry of catalog.handheldFrames) {
  handheldByVariant.set(entry.variant3D, { entry, mirrored: false });
  handheldByVariant.set(entry.mirroredVariant3D, { entry, mirrored: true });
}

export const CATALOG_SECTIONS = [
  "overview",
  "3d_devices",
  "handheld_devices",
  "design_elements",
  "curated_elements",
  "social_proof",
  "spotlights_and_effects",
  "settings_and_backgrounds",
] as const;

export type CatalogSection = (typeof CATALOG_SECTIONS)[number];

export function queryEditorCatalog(params: {
  section?: CatalogSection;
  family?: "iphone" | "android" | "duo";
  appearance?: "normal" | "dim-light" | "silhouette";
  orientation?: "upright" | "lean-left" | "lean-right" | "top-hanging";
  category?: string;
  search?: string;
  offset?: number;
  limit?: number;
}) {
  const section = params.section ?? "overview";
  const query = params.search?.trim().toLowerCase() ?? "";
  const limit = Math.max(1, Math.min(200, params.limit ?? 60));

  const offset = Math.max(0, params.offset ?? 0);
  const page = (totalMatched: number) => ({
    totalMatched,
    offset,
    nextOffset: offset + limit < totalMatched ? offset + limit : null,
  });

  if (section === "overview") {
    return {
      section,
      deviceFrames: DEVICE_FRAME_GUIDANCE,
      summary: {
        devices3dModels: editorCatalogJson.devices3d.models.length,
        handheldCalibratedPoses: catalog.handheldFrames.length,
        handheldOrientedVariants: catalog.handheldFrames.length * 2,
        vectorDesignElements: catalog.designElements.length,
        curatedIllustrationElements: catalog.curatedElements.length,
        socialProofPresentations: (catalog.socialProof.presentations as unknown[]).length,
        visualContactSheets: catalog.sheets.length,
      },
      sections: [
        { id: "3d_devices", what: "7 3D glTF models, 14 finishes, XYZ radian coordinate rules, 6 pose presets, 7 template placement recipes, Widescreen TV." },
        { id: "handheld_devices", what: "100 calibrated handheld poses (200 with -mirrored) across iPhone, Android Pixel, and iPhone Duo in normal, dim-light, and silhouette lighting." },
        { id: "design_elements", what: "182 theme-colorable vector SVGs (arrows, shapes, highlights, organic, waves, accents, patterns). Pass annotationId in edit_design add_node." },
        { id: "curated_elements", what: "31 curated SVG illustrations (people, communication, media, education, time-place, data-finance, wellness). Pass curatedElementId in edit_design add_node." },
        { id: "social_proof", what: "9 RatingNode presentations: stars, score, laurel-rating, laurel-award, testimonial, review-card, review-spotlight, review-editorial, milestone." },
        { id: "spotlights_and_effects", what: "Standalone flat UI spotlights (detachedSource), ImageArtworkEffects (mask, outline, frame, fadeBottom, blur, bg removal), artistic text, screenshot blur, store badges." },
        { id: "settings_and_backgrounds", what: "Canvas/theme/colorRefs, 4-tier background priority, selective panorama screenIds, 8 custom phone formats, shared libraries." },
      ],
      visualSheets: catalog.sheets.map(({ id, section: s, title }) => ({ id, section: s, title })),
      next: "Browse a specific section for exact IDs, or use mode preview with a sheet ID (e.g. 'handheld-iphone-normal', 'devices-3d-poses', 'elements-arrows', 'elements-curated', 'social-proof-presentations') to visually inspect options before editing.",
    };
  }

  if (section === "3d_devices") {
    return {
      section,
      deviceFrames: DEVICE_FRAME_GUIDANCE,
      ...catalog.devices3d,
      visualSheets: catalog.sheets
        .filter((s) => s.section === "3d_devices")
        .map(({ id, title }) => ({ id, title })),
    };
  }

  if (section === "handheld_devices") {
    const filtered = catalog.handheldFrames.filter((frame) => {
      if (params.family && frame.family !== params.family) return false;
      if (params.appearance && frame.appearance !== params.appearance) return false;
      if (params.orientation && frame.orientation !== params.orientation) return false;
      if (query) {
        const hay =
          `${frame.variant3D} ${frame.mirroredVariant3D} pose ${frame.poseNumber} ${frame.family} ${frame.appearance} ${frame.orientation} ${frame.description}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
    return {
      section,
      deviceFrames: DEVICE_FRAME_GUIDANCE,
      usage:
        'Apply with edit_design {action: "update_node", screen, nodeId, changes: {variant3D: "handheld-<id>", handheldFinish?: "<finish>"}}. Append "-mirrored" to flip the hand while keeping screen text readable. Setting a calibrated handheld-* variant automatically clears model3D and rescales the device.',
      ...page(filtered.length),
      items: filtered.slice(offset, offset + limit).map(({ thumbnailPath: _t, mirroredThumbnailPath: _m, ...rest }) => rest),
      visualSheets: catalog.sheets
        .filter((s) => s.section === "handheld_devices")
        .map(({ id, title }) => ({ id, title })),
      previewTip:
        'Use mode preview with sheet "handheld-iphone-normal" to view all 12 poses at once, or with handheldVariant "handheld-ymsc3k-mirrored" to inspect one exact oriented pose.',
    };
  }

  if (section === "design_elements") {
    const filtered = catalog.designElements.filter((el) => {
      if (params.category && el.category !== params.category) return false;
      if (query) {
        const hay = `${el.id} ${el.label} ${el.category} ${el.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
    return {
      section,
      usage:
        'Insert with edit_design {action: "add_node", screen, nodeType: "illustration", node: {annotationId: "<id>", position: {x, y}, primaryColor?: "#...", scale?, flipX?, flipY?, rotation?, opacity?, zIndex?}}. position is the center.',
      categories: ["arrows", "shapes", "highlights", "organic", "waves", "accents", "patterns"],
      ...page(filtered.length),
      items: filtered.slice(offset, offset + limit),
      visualSheets: catalog.sheets
        .filter((s) => s.section === "design_elements")
        .map(({ id, title }) => ({ id, title })),
    };
  }

  if (section === "curated_elements") {
    const filtered = catalog.curatedElements.filter((el) => {
      if (params.category && el.category !== params.category) return false;
      if (query) {
        const hay = `${el.id} ${el.label} ${el.category} ${el.keywords}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
    return {
      section,
      usage:
        'Insert with edit_design {action: "add_node", screen, nodeType: "illustration", node: {curatedElementId: "<id>", position: {x, y}, primaryColor?: "#...", scale?, flipX?, flipY?, artworkEffects?, zIndex?}}. position is the center.',
      categories: [
        "people",
        "communication",
        "media",
        "education",
        "time-place",
        "data-finance",
        "wellness",
      ],
      ...page(filtered.length),
      items: filtered.slice(offset, offset + limit),
      visualSheets: catalog.sheets
        .filter((s) => s.section === "curated_elements")
        .map(({ id, title }) => ({ id, title })),
    };
  }

  if (section === "social_proof") {
    return {
      section,
      ...catalog.socialProof,
      visualSheets: catalog.sheets
        .filter((s) => s.section === "social_proof")
        .map(({ id, title }) => ({ id, title })),
    };
  }

  if (section === "spotlights_and_effects") {
    return {
      section,
      ...catalog.spotlightsAndEffects,
    };
  }

  return {
    section,
    ...catalog.settingsAndBackgrounds,
  };
}

export function registerEditorCatalogTools(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  server.registerTool(
    "browse_editor_catalog",
    {
      title: "Browse Editor Design Catalog",
      description:
        "Discover what visual options, configurations, devices, presets, and design elements are possible in AppLaunchFlow Screenshot Studio and Social Graphics: 7 3D device models & pose recipes, 100 calibrated handheld poses (200 mirrored), Widescreen TV, 182 vector design elements, 31 curated illustration elements, 9 social proof presentations, standalone UI spotlights, artwork effects, and background/layout settings. Read-only.",
      inputSchema: z.object({
        section: z
          .enum(CATALOG_SECTIONS)
          .default("overview")
          .describe("Which catalog section to inspect."),
        family: z
          .enum(["iphone", "android", "duo"])
          .optional()
          .describe("For handheld_devices: filter by phone family."),
        appearance: z
          .enum(["normal", "dim-light", "silhouette"])
          .optional()
          .describe("For handheld_devices: filter by hand lighting style."),
        orientation: z
          .enum(["upright", "lean-left", "lean-right", "top-hanging"])
          .optional()
          .describe("For handheld_devices: filter by grip orientation."),
        category: z
          .string()
          .optional()
          .describe(
            "For design_elements (arrows, shapes, highlights, organic, waves, accents, patterns) or curated_elements (people, communication, media, education, time-place, data-finance, wellness).",
          ),
        search: z
          .string()
          .max(100)
          .optional()
          .describe("Keyword filter over element IDs, labels, tags, or descriptions."),
        offset: z.number().int().min(0).optional().describe(
          "For handheld_devices, design_elements and curated_elements, pass the previous nextOffset with the same filters. A null nextOffset ends the list.",
        ),
        limit: z.number().int().min(1).max(200).optional(),
      }),
    },
    async (args) => {
      try {
        return ok(queryEditorCatalog(args), `Loaded editor catalog (${args.section})`);
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "preview_editor_catalog",
    {
      title: "Preview Editor Catalog Visuals",
      description:
        "Returns a labeled visual contact sheet image (or one exact handheld pose image, including -mirrored) as MCP image content so you can visually inspect 3D angles, handheld grips, vector design elements, curated illustrations, and social proof presentations before choosing an ID. Read-only.",
      inputSchema: z.object({
        sheet: z
          .enum(SHEET_IDS)
          .optional()
          .describe(
            "Labeled contact sheet to inspect visually (ids are listed under visualSheets when browsing).",
          ),
        handheldVariant: z
          .string()
          .min(1)
          .max(100)
          .optional()
          .describe(
            'Inspect one exact calibrated handheld frame thumbnail, e.g. "handheld-ymsc3k" or "handheld-ymsc3k-mirrored".',
          ),
      }),
    },
    async ({ sheet, handheldVariant }) => {
      try {
        if ((!sheet && !handheldVariant) || (sheet && handheldVariant)) {
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            "Pass exactly one of sheet or handheldVariant.",
          );
        }

        let assetPath: string;
        let caption: string;
        let fallbackMime: string;

        if (sheet) {
          const info = sheetById.get(sheet);
          if (!info) {
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              `Unknown catalog sheet "${sheet}". Valid sheets: ${SHEET_IDS.join(", ")}.`,
            );
          }
          assetPath = info.path;
          caption = `${info.title} (${info.id})`;
          fallbackMime = "image/jpeg";
        } else {
          const match = handheldByVariant.get(handheldVariant!);
          if (!match) {
            throw new ToolInputError(
              "INVALID_TOOL_INPUT",
              `Unknown handheldVariant "${handheldVariant}". Browse section handheld_devices for valid IDs.`,
            );
          }
          assetPath = match.mirrored
            ? match.entry.mirroredThumbnailPath
            : match.entry.thumbnailPath;
          const tilt = match.mirrored
            ? -match.entry.tiltDegrees
            : match.entry.tiltDegrees;
          caption = `${handheldVariant} — Pose ${match.entry.poseNumber} (${match.entry.family}, ${match.entry.appearance}${match.mirrored ? ", mirrored" : ""}, tilt ${tilt}°). ${match.entry.description}`;
          fallbackMime = "image/webp";
        }

        const url = new URL(assetPath, client.credentials.baseUrl).href;
        const response = await fetch(url, {
          redirect: "error",
          signal: upstreamSignal(30_000),
        });
        if (!response.ok) {
          throw new Error(
            `Failed to fetch catalog visual (${response.status}) at ${assetPath}`,
          );
        }
        const bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.byteLength > 6 * 1024 * 1024) {
          throw new Error("Catalog visual is unexpectedly large");
        }
        const mimeType =
          response.headers.get("content-type")?.split(";")[0]?.trim() ||
          fallbackMime;

        if (!["image/jpeg", "image/webp", "image/png"].includes(mimeType)) {
          throw new Error(`Catalog preview unavailable for ${assetPath}. Expected an image.`);
        }
        return {
          content: [
            {
              type: "image" as const,
              data: bytes.toString("base64"),
              mimeType,
            },
            {
              type: "text" as const,
              text: caption,
            },
          ],
        };
      } catch (error) {
        return fail(error);
      }
    },
  );
}
