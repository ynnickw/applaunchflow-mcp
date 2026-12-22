import { nodes, invalid, type Doc } from "./design-operations.js";

export interface Band {
  y: number;
  height: number;
}

const GRADIENT_SAMPLES = 9;

function rgb(hex: string): number[] | undefined {
  const value = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex)?.[1];
  if (!value) return;
  const full =
    value.length === 3 ? [...value].map((c) => c + c).join("") : value;
  return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16));
}

function cropGradient(
  gradient: Doc | undefined,
  width: number,
  fullHeight: number,
  band: Band,
): Doc | undefined {
  const stops = gradient?.colors?.map(rgb);
  if (!gradient || gradient.type !== "linear" || !stops?.every(Boolean))
    return gradient;
  const angle = (((gradient.direction ?? 180) - 90) * Math.PI) / 180;
  const full = Math.hypot(width, fullHeight);
  const middle =
    0.5 +
    ((band.y + band.height / 2 - fullHeight / 2) * Math.sin(angle)) / full;
  const reach = Math.hypot(width, band.height) / full;
  const colors = Array.from({ length: GRADIENT_SAMPLES }, (_, i) => {
    const t = middle + (i / (GRADIENT_SAMPLES - 1) - 0.5) * reach;
    const at = Math.min(1, Math.max(0, t)) * (stops.length - 1);
    const from = Math.min(stops.length - 2, Math.floor(at));
    return (
      "#" +
      [0, 1, 2]
        .map((c) =>
          Math.round(
            stops[from][c] + (stops[from + 1][c] - stops[from][c]) * (at - from),
          )
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  });
  return { ...gradient, colors };
}

export function zoomLayout(source: Doc, band: Band): Doc {
  const height = Math.round(band.height);
  if (band.y < 0 || band.y + height > source.canvasHeight)
    invalid(
      `Choose a zoom band inside the ${source.canvasHeight} px high canvas.`,
    );
  const doc = structuredClone(source);
  const ratio = source.canvasHeight / height;
  const crop = (target: Doc) => {
    if (target.backgroundGradient)
      target.backgroundGradient = cropGradient(
        target.backgroundGradient,
        source.canvasWidth,
        source.canvasHeight,
        { y: band.y, height },
      );
  };
  doc.canvasHeight = height;
  crop(doc);
  for (const header of doc.headers ?? []) header.position.y -= band.y;
  for (const screen of doc.screens) {
    crop(screen);
    for (const { n } of nodes(screen)) {
      if (Number.isFinite(n.position?.y)) n.position.y -= band.y;
      if (n.textBox?.heightPercent) n.textBox.heightPercent *= ratio;
    }
  }
  return doc;
}
