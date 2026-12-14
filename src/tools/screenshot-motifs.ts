import { z } from "zod";
import artwork from "../resources/screenshot-motifs.json" with { type: "json" };
import { ToolInputError } from "../telemetry.js";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const colorMap = z.record(hex, hex);
export const motifId = z
  .string()
  .max(100)
  .refine(
    (id) => Object.hasOwn(artwork, id),
    "Use a screenshotMotif ID from a screenshot direction brief.",
  );

const motifs: Record<string, string> = artwork;
export function motifColors(id: string) {
  return [...new Set(motifs[id].match(/#[0-9a-f]{6}\b/gi))];
}

// Only the bundled, vector-only artwork is addressable here. A caller can
// substitute six-digit colors, never filenames, SVG fragments or URLs.
export async function motifUpload(
  id: string,
  colors: z.infer<typeof colorMap> = {},
) {
  if (!Object.hasOwn(motifs, id))
    throw new ToolInputError(
      "INVALID_UPLOAD_INPUT",
      "Unknown screenshot motif.",
    );
  const replacements = new Map(
    Object.entries(colorMap.parse(colors)).map(([key, value]) => [
      key.toLowerCase(),
      value,
    ]),
  );
  const svg = motifs[id].replace(
    /#[0-9a-f]{6}\b/gi,
    (key) => replacements.get(key.toLowerCase()) ?? key,
  );
  // The editor recolors raw SVGs as icons, including transparent fills.
  // Rasterize this one layer only, keeping the rest of the design editable.
  const { default: sharp } = await import("sharp");
  const buffer = await sharp(Buffer.from(svg)).png().toBuffer();
  return { buffer, filename: id + ".png", contentType: "image/png" };
}
