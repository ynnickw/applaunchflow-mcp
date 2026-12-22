import type { McpServer } from "@modelcontextprotocol/server";
import sharp from "sharp";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { ok, fail } from "./utils.js";
import { ToolInputError } from "../telemetry.js";

function invalid(reason: string): never {
  throw new ToolInputError("INVALID_TOOL_INPUT", reason);
}
const pos = z.number().positive();
const box = z.strictObject({
  x: z.number(),
  y: z.number(),
  width: pos,
  height: pos,
});
type Box = z.infer<typeof box>;
export function region(b: Box, w: number, h: number) {
  if (b.x < 0 || b.y < 0 || b.x + b.width > w || b.y + b.height > h)
    invalid("Crop falls outside the capture.");
  return { x: b.x / w, y: b.y / h, width: b.width / w, height: b.height / h };
}
const point = z.strictObject({ x: z.number(), y: z.number() });
const projectedCapture = z.tuple([point, point, point, point]);
const previewMeasurement = z.strictObject({
  panel: box.describe("Full panel bounds in preview pixels, excluding gaps."),
  bounds: box.describe("Bounds of the projected source crop before adding the magnifier, in the same preview pixels."),
  canvasWidth: pos,
  canvasHeight: pos,
});

export function linkedPlacement(
  source: Box,
  corners?: z.infer<typeof projectedCapture>,
  measurement?: z.infer<typeof previewMeasurement>,
) {
  if (measurement && corners)
    invalid("Supply either previewMeasurement or projectedCapture.");
  if (measurement) {
    const { panel, bounds, canvasWidth, canvasHeight } = measurement;
    return {
      position: {
        x: (bounds.x + bounds.width / 2 - panel.x) * canvasWidth / panel.width,
        y: (bounds.y + bounds.height / 2 - panel.y) * canvasHeight / panel.height,
      },
      overflow: true,
    };
  }
  if (corners) return { position: projectedCropCenter(source, corners), overflow: true };
  return {};
}

export function projectedCropCenter(
  crop: Box,
  corners: z.infer<typeof projectedCapture>,
) {
  const [a, b, c, d] = corners;
  const crosses = corners.map((p,i) => {
    const q = corners[(i+1)%4], r = corners[(i+2)%4];
    return (q.x-p.x)*(r.y-q.y)-(q.y-p.y)*(r.x-q.x);
  });
  if (!crosses.every(v => v > 0) && !crosses.every(v => v < 0))
    invalid("Provide four distinct capture corners in perimeter order.");
  const dx = a.x-b.x+c.x-d.x, dy = a.y-b.y+c.y-d.y;
  const det = (b.x-c.x)*(d.y-c.y)-(d.x-c.x)*(b.y-c.y);
  const g = (dx*(d.y-c.y)-dy*(d.x-c.x))/det;
  const h = (dy*(b.x-c.x)-dx*(b.y-c.y))/det;
  const axis = (k: "x"|"y") => {
    const project = (u:number,v:number) =>
      (a[k]+(b[k]*(1+g)-a[k])*u+(d[k]*(1+h)-a[k])*v)/(1+g*u+h*v);
    const {x,y,width:w,height:t} = crop;
    const values = [project(x,y),project(x+w,y),project(x+w,y+t),project(x,y+t)];
    return (Math.min(...values)+Math.max(...values))/2;
  };
  return {x:axis("x"),y:axis("y")};
}
export function fit(
  b: Box,
  t: Box,
  p: { x: number; y: number },
  scale: number,
) {
  const ratio = Math.min(t.width / b.width, t.height / b.height);
  return {
    scale: scale * ratio,
    position: {
      x: t.x + t.width / 2 + (p.x - b.x - b.width / 2) * ratio,
      y: t.y + t.height / 2 + (p.y - b.y - b.height / 2) * ratio,
    },
  };
}
export function registerStudio(server: McpServer, client: AppLaunchFlowClient) {
  server.registerTool(
    "fit_device",
    {
      title: "Fit Device",
      description:
        "Fit measured visible display bounds into a safe target rectangle, ignoring the arm. Supply the current device position, scale and both boxes in canvas units. Apply returned changes and inspect the render.",
      inputSchema: z.strictObject({
        display: box,
        target: box,
        position: z.strictObject({ x: z.number(), y: z.number() }),
        scale: pos,
      }),
    },
    async (a) =>
      ok(
        fit(a.display, a.target, a.position, a.scale),
        "Apply to the screenshot node. Verify fingers and headline.",
      ),
  );
  server.registerTool(
    "suggest_magnifier",
    {
      title: "Suggest Magnifier",
      description:
        "Spotlight a key feature for emphasis or readability. Supply previewMeasurement or projectedCapture to center on the projected UI and allow overflow. Without either, returns crop settings only, no position.",
      inputSchema: z.strictObject({
        crop: box,
        width: pos,
        height: pos,
        screenshotId: z.string().min(1),
        targetWidth: pos,
        previewMeasurement: previewMeasurement.optional().describe(
          "Measure the UI on an unmagnified panel, including tilted or partially visible phones. Use instead of projectedCapture.",
        ),
        projectedCapture: projectedCapture.optional().describe(
          "For tilted or 3D devices, supply the four projected corners of the original capture in panel canvas units, TL TR BR BL, after fit and rotation. Exclude the bezel. Returns an aligned position.",
        ),
      }),
    },
    async (a) => {
      try {
        const sourceRegion = region(a.crop, a.width, a.height);
        const placement = linkedPlacement(sourceRegion, a.projectedCapture, a.previewMeasurement);
        return ok(
          {
            sourceRegion,
            ...placement,
            screenshotId: a.screenshotId,
            spotlightWidth: a.targetWidth,
            scale: 1,
            presentation: "perspective",
            rotation: 0,
            shadowEnabled: true,
          },
          "position" in placement
            ? "Keep the returned center and zero rotation. Preview adjacent panels for collisions. Recompute after pose changes."
            : "Position missing. Preview without the magnifier and call again with previewMeasurement or projectedCapture. Never substitute the canvas midpoint.",
        );
      } catch (e) {
        return fail(e);
      }
    },
  );
  server.registerTool(
    "fit_headline",
    {
      title: "Fit Headline",
      description:
        "Estimate balanced headline lines and size within canvas bounds. Use measured average glyph width in em for the font if available. Inspect line breaks after rendering.",
      inputSchema: z.strictObject({
        text: z.string().trim().min(1).max(180),
        width: pos,
        height: pos,
        maxSize: pos,
        em: pos.default(0.56),
        font: z.string().min(1),
        weight: z.number().int().min(100).max(1000).default(900),
      }),
    },
    async (a) => {
      const words = a.text.split(/\s+/);
      let lines = [a.text],
        size = 0;
      for (let i = 1; i <= words.length; i++) {
        const parts = [
          words.slice(0, i).join(" "),
          words.slice(i).join(" "),
        ].filter(Boolean);
        const s = Math.min(
          a.maxSize,
          a.height / (parts.length * 1.04),
          a.width /
            (a.em * Math.max(...parts.map((p) => Array.from(p).length))),
        );
        if (s > size) {
          size = s;
          lines = parts;
        }
      }
      return ok(
        {
          width: a.width,
          lineHeight: 1.04,
          letterSpacing: 0,
          richContent: {
            type: "doc",
            attrs: {
              defaultFontFamily: a.font,
              defaultFontWeight: a.weight,
              defaultFontSize: Math.max(1, Math.floor(size)),
            },
            content: lines.map((text) => ({
              type: "paragraph",
              content: [{ type: "text", text }],
            })),
          },
        },
        "Estimated fit. Preserve any emphasis marks and recheck adjacent panels.",
      );
    },
  );
}

export async function designSheet(rows: string[][], height: number) {
  if (
    !rows.length ||
    rows.length > 3 ||
    rows.some((row) => !row.length || row.length > 6)
  )
    invalid("Missing rendered screens.");
  const items: sharp.OverlayOptions[] = [];
  let width = 0;
  for (const [i, row] of rows.entries()) {
    let left = 0;
    if (rows.length > 1) {
      const letters = [
        "M4 34L16 5L28 34M9 24H23",
        "M6 34V5H17C29 5 29 19 17 19H6H18C31 19 31 34 18 34Z",
        "M27 10C20 0 5 5 5 20S20 39 27 29",
      ];
      const label = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" rx="12" fill="#20212a"/><path transform="translate(8 4)" d="${letters[i]}" fill="none" stroke="white" stroke-width="4" stroke-linejoin="round"/></svg>`,
      );
      items.push({
        input: label,
        left: 8,
        top: i * (height + 10) + Math.floor((height - 48) / 2),
      });
      left = 64;
    }
    for (const png of row) {
      const { data, info } = await sharp(Buffer.from(png, "base64"), {
        limitInputPixels: 20000000,
      })
        .resize({
          height,
          width: Math.floor(2400 / row.length),
          fit: "inside",
        })
        .png()
        .toBuffer({ resolveWithObject: true });
      items.push({ input: data, left, top: i * (height + 10) });
      left += info.width + 8;
    }
    width = Math.max(width, left);
  }
  const jpeg = await sharp({
    create: {
      width,
      height: rows.length * (height + 10),
      channels: 3,
      background: "#eeeeee",
    },
  })
    .composite(items)
    .jpeg({ quality: 91 })
    .toBuffer();

  return jpeg;
}
