import sharp from "sharp";

export async function renderSet(frames: (Buffer | null)[], landscape: boolean) {
  const columns = Math.min(landscape ? 3 : 10, frames.length);
  const w = landscape ? 498 : 196,
    h = landscape ? 230 : 424;
  const gap = 4;
  const tiles: sharp.OverlayOptions[] = [];
  for (const [i, frame] of frames.entries()) {
    const left = (i % columns) * (w + gap),
      top = Math.floor(i / columns) * (h + gap);
    if (frame) {
      tiles.push({
        left,
        top,
        input: await sharp(frame, { limitInputPixels: 1500000 })
          .resize(w, h, { fit: "contain", background: "#f2f3f5" })
          .png()
          .toBuffer(),
      });
    } else {
      tiles.push({
        left,
        top,
        input: Buffer.from(
          `<svg width="${w}" height="${h}"><rect width="100%" height="100%" fill="#e5e7eb"/><path d="M${w / 2 - 12} ${h / 2 - 12}l24 24m0 -24l-24 24" stroke="#64748b" stroke-width="3"/></svg>`,
        ),
      });
    }
  }
  const base = sharp({
    create: {
      width: columns * (w + gap) - gap,
      height: Math.ceil(frames.length / columns) * (h + gap) - gap,
      channels: 3,
      background: "#f2f3f5",
    },
  }).composite(tiles);
  return base.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}
