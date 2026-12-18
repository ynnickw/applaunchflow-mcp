type UnknownRecord = Record<string, unknown>;

export type Severity = "error" | "warning" | "info";
export interface DesignFinding {
  code: string;
  severity: Severity;
  screens?: number[];
  message: string;
  fix?: string;
}

export interface ReviewPalette {
  brand: string[];
  status: string[];
}

const HEX = /^#[0-9a-f]{6}$/i;

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function list(value: unknown): UnknownRecord[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function num(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function rgb(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function saturation(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const l = (max + min) / 2;
  return (max - min) / (l > 0.5 ? 2 - max - min : max + min);
}

function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function distance(a: string, b: string) {
  const [ar, ag, ab] = rgb(a);
  const [br, bg, bb] = rgb(b);
  return Math.hypot(ar - br, ag - bg, ab - bb);
}

interface TextInfo {
  text: string;
  size: number;
  color?: string;
  y: number;
}

function textInfo(node: UnknownRecord): TextInfo {
  const rich = isRecord(node.richContent) ? node.richContent : {};
  const attrs = isRecord(rich.attrs) ? rich.attrs : {};
  let size = num(attrs.defaultFontSize);
  let color = typeof attrs.defaultColor === "string" ? attrs.defaultColor : undefined;
  const words: string[] = [];
  for (const block of list(rich.content))
    for (const inline of list(block.content)) {
      if (inline.type !== "text" || typeof inline.text !== "string") continue;
      words.push(inline.text);
      for (const mark of list(inline.marks)) {
        if (mark.type !== "textStyle" || !isRecord(mark.attrs)) continue;
        size = Math.max(size, num(Number(mark.attrs.fontSize)));
        if (typeof mark.attrs.color === "string" && HEX.test(mark.attrs.color)) color ??= mark.attrs.color;
      }
    }
  const position = isRecord(node.position) ? node.position : {};
  return { text: words.join(" ").replace(/\s+/g, " ").trim(), size: size || 60, color, y: num(position.y) };
}

type Device = "none" | "flat" | "3d" | "3d-frontal" | "handheld";

function deviceOf(shot: UnknownRecord | undefined): Device {
  if (!shot) return "none";
  if (isRecord(shot.model3D)) {
    const angled = Math.abs(num(shot.model3D.rotationX)) > 0.05 || Math.abs(num(shot.model3D.rotationY)) > 0.05;
    return angled ? "3d" : "3d-frontal";
  }
  const variant = typeof shot.variant3D === "string" ? shot.variant3D : "";
  if (variant.startsWith("handheld")) return "handheld";
  if (variant && variant !== "flat" && variant !== "none") return "3d";
  return "flat";
}

function zone(y: number, height: number) {
  const ratio = y / Math.max(height, 1);
  return ratio < 0.34 ? "top" : ratio < 0.66 ? "middle" : "bottom";
}

function capturePath(shot: UnknownRecord) {
  for (const key of ["path", "iosPath", "androidPath"])
    if (typeof shot[key] === "string" && shot[key]) return String(shot[key]);
  return undefined;
}

function collectColors(value: unknown, into: Set<string>, key = "") {
  if (typeof value === "string") {
    if (HEX.test(value) && /colou?r|fill|colors/i.test(key) && !/shadow/i.test(key)) into.add(value.toUpperCase());
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectColors(item, into, key);
    return;
  }
  if (!isRecord(value)) return;
  for (const [child, item] of Object.entries(value)) {
    if (child === "shadow" || child === "signedUrl" || child.endsWith("SignedUrl")) continue;
    collectColors(item, into, child);
  }
}

export interface ScreenSummary {
  index: number;
  device: Device;
  deviceCount: number;
  headline?: string;
  headlineZone?: string;
  artwork: number;
  background: "image" | "gradient" | "color";
  signature: string;
}

export function summarizeScreens(layout: UnknownRecord): ScreenSummary[] {
  const height = num(layout.canvasHeight, 2796);
  return list(layout.screens).map((screen, index) => {
    const shots = list(screen.screenshots).filter((s) => !s.hidden);
    const texts = list(screen.texts)
      .filter((t) => !t.hidden)
      .map(textInfo)
      .filter((t) => t.text);
    const headline = [...texts].sort((a, b) => b.size - a.size)[0];
    const artwork = list(screen.illustrations).filter((n) => !n.hidden).length + list(screen.emojis).length;
    const device = deviceOf(shots[0]);
    const firstShot = shots[0];
    const shotZone = firstShot && isRecord(firstShot.position) ? zone(num(firstShot.position.y), height) : "none";
    const headlineZone = headline ? zone(headline.y, height) : undefined;
    return {
      index,
      device,
      deviceCount: shots.length,
      headline: headline?.text,
      headlineZone,
      artwork,
      background: screen.backgroundImage ? "image" : screen.backgroundGradient ? "gradient" : "color",
      signature: [device.replace("-frontal", ""), shots.length, headlineZone ?? "no-text", shotZone, artwork ? "art" : "plain"].join("|"),
    };
  });
}

export function reviewLayout(
  layout: UnknownRecord,
  palette: ReviewPalette,
  options: { serverWarnings?: string[]; assetIssues?: string[] } = {},
) {
  const findings: DesignFinding[] = [];
  const width = num(layout.canvasWidth, 1290);
  const screens = list(layout.screens);
  const summaries = summarizeScreens(layout);

  for (const issue of options.assetIssues ?? [])
    findings.push({ code: "missing-asset", severity: "error", message: issue, fix: "Re-upload or replace the asset before any visual approval." });
  for (const warning of options.serverWarnings ?? []) {
    const match = /^Screen (\d+)/.exec(warning);
    findings.push({ code: "configuration", severity: "warning", ...(match ? { screens: [Number(match[1]) - 1] } : {}), message: warning });
  }

  if (summaries.length >= 3) {
    const [a, b, c] = summaries;
    if (a.signature === b.signature && b.signature === c.signature)
      findings.push({
        code: "opening-trio-same",
        severity: "warning",
        screens: [0, 1, 2],
        message: `The first three screens share one composition (${a.signature}). Store search shows these three side by side, so they read as one repeated frame.`,
        fix: "Vary at least one of device treatment, device count, headline position or artwork across screens 1-3, or make the repetition a deliberate system with a strong hero first.",
      });
  }
  if (summaries.length >= 5 && new Set(summaries.map((s) => s.signature)).size === 1)
    findings.push({
      code: "monotone-set",
      severity: "info",
      message: "Every screen uses the same composition. That works for a deliberately minimal system; otherwise add one or two rhythm breaks (a panorama pair, a zoomed detail, a two-device screen).",
    });

  const opening = summaries.slice(0, 3).filter((s) => s.deviceCount);
  if (opening.length >= 2 && opening.every((s) => s.device === "3d-frontal" || s.device === "flat"))
    findings.push({
      code: "flat-opening",
      severity: "info",
      screens: opening.map((s) => s.index),
      message: "Every device in the opening screens faces the camera straight on. That is the clean default; one angled 3D hero or handheld adds depth if the concept wants energy.",
    });

  const seenCaptures = new Map<string, number[]>();
  const seenArt = new Map<string, number[]>();
  const usedColors = new Set<string>();
  screens.forEach((screen, index) => {
    const summary = summaries[index];
    if (!summary.headline)
      findings.push({ code: "no-headline", severity: "info", screens: [index], message: "No visible headline. Fine for a deliberate visual-only screen, otherwise add one benefit headline." });
    const texts = list(screen.texts).filter((t) => !t.hidden).map(textInfo).filter((t) => t.text);
    const headline = [...texts].sort((a, b) => b.size - a.size)[0];
    if (headline) {
      const words = headline.text.split(/\s+/).length;
      if (words > 7)
        findings.push({ code: "wordy-headline", severity: "warning", screens: [index], message: `Headline has ${words} words ("${headline.text.slice(0, 80)}").`, fix: "Keep headlines to 2-6 words; move detail into a smaller subline or cut it." });
      if (headline.size / width < 0.055)
        findings.push({ code: "small-headline", severity: "warning", screens: [index], message: `Largest text is ${Math.round(headline.size)}px on a ${width}px canvas and will be hard to read in search results.`, fix: `Use at least ${Math.round(width * 0.065)}px for the headline.` });
      const background = typeof screen.backgroundColor === "string" ? screen.backgroundColor : typeof layout.backgroundColor === "string" ? layout.backgroundColor : undefined;
      if (headline.color && background && HEX.test(background) && !screen.backgroundImage && !screen.backgroundGradient && contrast(headline.color, background) < 3)
        findings.push({ code: "low-contrast-headline", severity: "warning", screens: [index], message: `Headline ${headline.color} on ${background} has contrast ${contrast(headline.color, background).toFixed(1)}:1.`, fix: "Use the text role color or darken/lighten the background." });
    }
    for (const shot of list(screen.screenshots)) {
      const path = capturePath(shot);
      if (path) seenCaptures.set(path, [...(seenCaptures.get(path) ?? []), index]);
    }
    if (summary.artwork > (summary.deviceCount ? 3 : 6))
      findings.push({
        code: "busy-artwork",
        severity: "warning",
        screens: [index],
        message: summary.deviceCount ? `${summary.artwork} artwork elements compete with the capture.` : `${summary.artwork} artwork elements crowd this screen.`,
        fix: "Keep one hero artwork and at most two small accents per screen.",
      });
    for (const art of list(screen.illustrations)) {
      const key = typeof art.path === "string" ? art.path : typeof art.imageUrl === "string" ? art.imageUrl : undefined;
      if (key) seenArt.set(key, [...(seenArt.get(key) ?? []), index]);
    }
    const colors = new Set<string>();
    collectColors({ ...screen, screenshots: undefined, magnifiers: undefined }, colors);
    for (const color of colors) usedColors.add(color);
  });

  for (const [path, at] of seenCaptures) {
    const unique = [...new Set(at)];
    if (unique.length > 1)
      findings.push({ code: "duplicate-capture", severity: "warning", screens: unique, message: `The same capture (${path.split("/").pop()}) appears on screens ${unique.map((i) => i + 1).join(", ")}.`, fix: "Show a different feature on each screen unless the repeat is an intentional before/after or panorama." });
  }
  for (const [path, at] of seenArt) {
    const unique = [...new Set(at)];
    if (unique.length >= 3)
      findings.push({ code: "repeated-artwork", severity: "info", screens: unique, message: `The same artwork (${path.split("/").pop()}) repeats on ${unique.length} screens.`, fix: "Use complementary assets from one pack instead of repeating one." });
  }

  const reference = [...palette.brand, ...palette.status].filter((c) => HEX.test(c));
  const offBrand = reference.length
    ? [...usedColors].filter((color) => saturation(color) >= 0.35 && !reference.some((ref) => distance(ref, color) < 70))
    : [];
  if (offBrand.length)
    findings.push({
      code: "off-brand-color",
      severity: "warning",
      message: `Saturated colors outside the brand palette: ${offBrand.slice(0, 6).join(", ")}.`,
      fix: "Map them to brand roles (accent, primary) or neutrals. Do not turn status colors into the main brand color.",
    });
  const statusAsBrand = palette.status.filter((status) => [...usedColors].some((c) => distance(c, status) < 40));
  if (statusAsBrand.length && reference.length)
    findings.push({
      code: "status-color-used",
      severity: "info",
      message: `Status colors from the app UI appear in the design chrome: ${statusAsBrand.join(", ")}. Keep them for meaning (good/bad, ranges), not as decoration.`,
    });

  return { findings, screens: summaries, colorsUsed: [...usedColors] };
}

export function imageSize(bytes: Uint8Array): { width: number; height: number } | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return { width: view.getUint32(16), height: view.getUint32(20) };
  if (bytes.length >= 30 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") {
    const chunk = String.fromCharCode(...bytes.slice(12, 16));
    if (chunk === "VP8X") return { width: 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)), height: 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16)) };
    if (chunk === "VP8 ") return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = view.getUint32(21, true);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    return undefined;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) return undefined;
      const marker = bytes[offset + 1];
      const length = view.getUint16(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
        return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
      offset += 2 + length;
    }
  }
  return undefined;
}

export const VISUAL_CHECKLIST = [
  "Compare with the chosen reference at equal scale. Check gaps above and below devices, the visual weight of artwork and continuous backgrounds across seams.",
  "Inspect each magnifier at detail size. Align the card to the displayed UI, fully cover the original detail and keep adjacent buttons, icons and navigation intact.",
  "Screen 1 states the core value in under two seconds at search-result size (about 300 px tall).",
  "Each headline matches what its capture shows.",
  "Captures stay legible: key UI is not hidden behind artwork, magnifiers or text.",
  "Type scale, alignment and margins are consistent across screens.",
  "Artwork shares one style and sits behind or beside the device, not on top of key UI.",
  "Colors follow the brand: one accent, neutral surfaces, status colors only where they carry meaning.",
  "The sequence tells a story: hero, top features, proof or detail, closing benefit.",
];

export function compareReference(layout: UnknownRecord, reference: UnknownRecord): DesignFinding[] {
  const changes = new Map<string, number[]>();
  const current = list(layout.screens);
  const original = list(reference.screens);
  function metrics(screen: UnknownRecord, source: UnknownRecord) {
    const width = num(source.canvasWidth, 1290);
    const height = num(source.canvasHeight, 2796);
    const visible = (field: string) => list(screen[field]).filter(n => !n.hidden);
    const title = visible("texts").map(textInfo).sort((a,b) => b.size-a.size)[0];
    const photo = visible("screenshots")[0];
    const bg = screen.backgroundColor ?? source.backgroundColor;
    const stripes = visible("pills").filter(n => num(n.width) > width && num(n.height) < height * .1);
    return {
      background: typeof bg === "string" ? bg : "",
      stripes: stripes.length,
      handheld: deviceOf(photo) === "handheld",
      titleY: title && title.y / height,
      titleSize: title && title.size / width,
      art: Math.max(0, ...visible("illustrations").filter(n=>n.path).map(n=>num(n.width)*num(n.scale,1)/width)),
      lenses: visible("magnifiers").map(n=>({
        y: isRecord(n.position) ? num(n.position.y) / height : 0,
        detached: !!n.detachedSource,
      })),
    };
  }
  original.forEach((source, index) => {
    if (!current[index]) return;
    const a = metrics(source, reference), b = metrics(current[index], layout);
    function flag(reason: string) {
      const affected = changes.get(reason) ?? [];
      affected.push(index);
      changes.set(reason, affected);
    }
    if (HEX.test(a.background) && HEX.test(b.background) && distance(a.background,b.background)>70)
      flag("Background color changed substantially");
    if (a.stripes >= 2 && !b.stripes) flag("Full-width background bands removed");
    if (a.handheld && !b.handheld) flag("Handheld pose removed");
    if (a.art >= .4 && b.art < .65*a.art) flag("Feature illustration removed or substantially smaller");
    if (a.titleSize && (!b.titleSize || b.titleSize < a.titleSize*.72 || Math.abs(a.titleY-b.titleY)>.18))
      flag("Headline scale or vertical alignment changed");
    if (a.lenses.some((lens,i)=> !b.lenses[i] || lens.detached!==b.lenses[i].detached || Math.abs(lens.y-b.lenses[i].y)>.08))
      flag("Magnifier missing, detached differently or shifted vertically");
  });
  return Array.from(changes, ([message,screens]) => ({
    code:"reference-drift",severity:"warning",message,screens,
    fix:"Compare both rendered strips at equal scale. Keep only intentional changes and inspect each magnified crop at detail size.",
  }));
}
