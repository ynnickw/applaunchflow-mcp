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

function visible(screen: UnknownRecord, field: string) {
  return list(screen[field]).filter((node) => !node.hidden);
}

function isHandheld(shot: UnknownRecord) {
  return deviceOf(shot) === "handheld";
}

function themeGaps(layout: UnknownRecord, used: Set<string>) {
  if (!isRecord(layout.themeColors)) return undefined;
  const roles = Object.values(layout.themeColors).filter(
    (value): value is string => typeof value === "string" && HEX.test(value),
  );
  const accents = [...used].filter((color) => saturation(color) >= 0.35);
  const outside = accents.filter((color) => !roles.some((role) => distance(role, color) < 60));
  return outside.length * 2 > accents.length ? outside : [];
}

function reviewSet(layout: UnknownRecord, summaries: ScreenSummary[]): DesignFinding[] {
  const findings: DesignFinding[] = [];
  const width = num(layout.canvasWidth, 1290);
  const height = num(layout.canvasHeight, 2796);
  const screens = list(layout.screens);
  const at = (match: (screen: UnknownRecord) => boolean) =>
    screens.flatMap((screen, index) => (match(screen) ? [index] : []));

  const pictures = at((screen) => isRecord(screen.backgroundImage) && Boolean(screen.backgroundImage.storagePath || screen.backgroundImage.url));
  if (pictures.length > 1)
    findings.push({
      code: "separate-backgrounds",
      severity: "warning",
      screens: pictures,
      message: "Each of these screens has its own full background picture, so they do not connect and nothing drawn in them can be moved.",
      fix: "Use a plain background, place each drawing as its own illustration and run one shape through the set with extend_across_screens and screens.",
    });

  const slices = screens.flatMap((screen, index) =>
    visible(screen, "illustrations").flatMap((art) => {
      const artWidth = num(art.width, num(art.referenceWidth)) * num(art.scale, 1);
      return isRecord(art.position) && !art.overflow && typeof art.path === "string" &&
        Math.abs(artWidth - width) < width * 0.06 && Math.abs(num(art.position.x) - width / 2) < width * 0.03
        ? [{ index, path: art.path }]
        : [];
    }),
  );
  if (new Set(slices.map((slice) => slice.path)).size > 1 && new Set(slices.map((slice) => slice.index)).size > 1)
    findings.push({
      code: "sliced-artwork",
      severity: "warning",
      screens: [...new Set(slices.map((slice) => slice.index))],
      message: "Different screen-wide pictures sit on several screens. If they are pieces of one drawing or groups of several drawings, they cannot be moved separately.",
      fix: "Upload the whole shape once and use extend_across_screens with screens. Place every other drawing as its own illustration.",
    });

  const cutHands = at((screen) => visible(screen, "screenshots").some((shot) => isHandheld(shot) && shot.overflow === undefined));
  if (cutHands.length && screens.length > 1)
    findings.push({
      code: "handheld-cut",
      severity: "warning",
      screens: cutHands,
      message: "The hand stops at the screen edge instead of continuing on the next screen.",
      fix: "Turn on overflow with extend_across_screens and check the neighbouring screen.",
    });

  const covered = at((screen) =>
    visible(screen, "illustrations").some((art) => {
      const artWidth = num(art.width, num(art.referenceWidth)) * num(art.scale, 1);
      const { position } = art;
      return isRecord(position) && artWidth >= width * 0.3 && !/annotations\//.test(String(art.path ?? "")) &&
        visible(screen, "screenshots").some((shot) =>
          isRecord(shot.position) && num(art.zIndex) > num(shot.zIndex) &&
          Math.abs(num(position.x) - num(shot.position.x)) < width * 0.22 &&
          Math.abs(num(position.y) - num(shot.position.y)) < height * 0.25);
    }),
  );
  if (covered.length)
    findings.push({
      code: "artwork-over-ui",
      severity: "warning",
      screens: covered,
      message: "Large artwork sits in front of the middle of the device and probably hides the interface.",
      fix: "Move it to the device edge or place it behind the device.",
    });

  if (screens.length < 3) return findings;
  const connected = isRecord(layout.panoramaBackground) || screens.some((screen) =>
    [...visible(screen, "illustrations"), ...visible(screen, "blobs"), ...visible(screen, "texts")].some((node) => node.overflow) ||
    visible(screen, "screenshots").some((shot) => shot.overflow));
  if (!connected)
    findings.push({
      code: "unconnected-set",
      severity: "warning",
      message: "Nothing continues from one screen to the next, so the set reads as separate pictures.",
      fix: "Run one quiet shape behind the devices with extend_across_screens and screens, or let a hand or drawing cross an edge.",
    });

  const plain = summaries.filter((summary) => summary.deviceCount);
  if (plain.length >= 4 && plain.every((summary) =>
    (summary.device === "flat" || summary.device === "3d-frontal") && !summary.artwork &&
    !visible(screens[summary.index], "magnifiers").length && !visible(screens[summary.index], "ratings").length))
    findings.push({
      code: "plain-set",
      severity: "warning",
      message: "Every screen is a straight device with a headline. No angle, hand, magnifier, drawing or proof gives the set a focal point.",
      fix: "Give at least the first screens one, unless the brief asks for a plain set.",
    });
  return findings;
}

export const proofCard = (node: UnknownRecord) =>
  /^(review-|testimonial)/.test(String(node.presentation ?? "")) && HEX.test(String(node.cardColor ?? ""))
    ? String(node.cardColor)
    : undefined;

const PLACEHOLDER_PROOF =
  /my new favou?rite app|\byour (review|quote|award|total)\b|^(reviewer|customer) name$|^100K\+\s+downloads$|lorem ipsum/im;
const STORE_RECOGNITION = /editors?['’]?s?['’]? choice|(app|game) of the (day|week|month|year)|\bapple design award/i;
const STORE_CLAIM = /\b\d[.,]\d\s*(★|stars?\b)|★{3,}|\b\d[\d.,]*\s*[km]?\+?\s*(downloads|installs|ratings|reviews)\b|#\s?1\b/i;

function reviewProof(layout: UnknownRecord): DesignFinding[] {
  const findings: DesignFinding[] = [];
  list(layout.screens).forEach((screen, index) => {
    const ratings = visible(screen, "ratings");
    const words = [
      ...ratings.map((node) => String(node.label ?? "")),
      ...visible(screen, "badges").map((node) => `${node.text ?? ""} ${node.subtext ?? ""}`),
      ...[...visible(screen, "texts"), ...visible(screen, "pills")].map((node) => textInfo(node).text),
    ];
    const found = (pattern: RegExp) => words.find((text) => text.split("\n").some((line) => pattern.test(line)) || pattern.test(text));
    const report = (code: string, message: string, fix: string) =>
      findings.push({ code, severity: "warning", screens: [index], message, fix });
    const sample = found(PLACEHOLDER_PROOF);
    if (sample)
      report("placeholder-proof", `"${sample.replace(/\s+/g, " ").slice(0, 60)}" looks like sample text, not a real review or number.`, "Replace it with a public rating or review of this app, or remove the element.");
    const recognition = found(STORE_RECOGNITION);
    if (recognition)
      report("store-recognition", `"${recognition.replace(/\s+/g, " ").slice(0, 60)}" is a recognition given by the store. Apple and Google do not want it in screenshots.`, "Use a rating with its count, a review or press coverage instead.");
    if (layout.platform === "android" && (ratings.length || found(STORE_CLAIM)))
      report("play-store-claims", "Google asks for Play screenshots without ratings, reviews, rankings or download counts and may not promote the app otherwise.", "Show checkable facts about the app on the Play version. Keep the proof on the App Store version.");
    for (const node of ratings) {
      const card = proofCard(node);
      const surface = String(card ?? screen.backgroundColor ?? layout.backgroundColor ?? "");
      const ink = String(node.labelColor ?? "");
      if (HEX.test(surface) && HEX.test(ink) && (card || !(screen.backgroundGradient || screen.backgroundImage)) && contrast(ink, surface) < 3)
        report("low-contrast-proof", `The text of ${node.id} (${ink}) is hard to read on ${surface}.`, "Set labelColor to a color that stands out from the card or background.");
    }
  });
  return findings;
}

const SET_FINDINGS = new Set(["unconnected-set", "plain-set", "stale-theme"]);

export interface ScreenSummary {
  index: number;
  device: Device;
  deviceCount: number;
  headline?: string;
  headlineZone?: string;
  artwork: number;
  background: "image" | "gradient" | "panorama" | "color";
  signature: string;
}

export function summarizeScreens(layout: UnknownRecord): ScreenSummary[] {
  const height = num(layout.canvasHeight, 2796);
  const screens = list(layout.screens);
  const panorama = isRecord(layout.panoramaBackground) ? layout.panoramaBackground : undefined;
  const selected = new Set(Array.isArray(panorama?.screenIds) ? panorama.screenIds : []);
  const all = !screens.some((screen) => selected.has(screen.id));
  return screens.map((screen, index) => {
    const inPanorama = panorama && (all || selected.has(screen.id));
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
      background: screen.backgroundImage ? "image" : screen.backgroundGradient ? "gradient"
        : inPanorama ? "panorama" : !screen.backgroundColor && layout.backgroundGradient ? "gradient" : "color",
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
      message: "Every device in the opening screens faces the camera straight on. Keep this treatment if the UI reads clearly. Check whether each panel demonstrates a distinct benefit.",
    });

  const possibleBackdrops = screens.flatMap((screen, index) => {
    if (summaries[index].background !== "color") return [];
    const behindDevice = list(screen.illustrations).some((art) =>
      !art.hidden && !art.rotation && !art.overflow && isRecord(art.position) &&
      Math.abs(num(art.position.x) - width / 2) <= 1 &&
      Math.abs(num(art.position.y) - num(layout.canvasHeight, 2796) / 2) <= 1 &&
      num(art.width) * num(art.scale, 1) >= width &&
      list(screen.screenshots).some(shot => !shot.hidden && num(shot.zIndex) > num(art.zIndex)),
    );
    return behindDevice ? [index] : [];
  });
  if (possibleBackdrops.length)
    findings.push({
      code: "possible-backdrop",
      severity: "info",
      screens: possibleBackdrops,
      message: "Centered artwork spans the canvas behind a device.",
      fix: "Keep a photo or texture as backgroundImage or panoramaBackground. Split a picture that contains several drawings into one illustration each.",
    });

  findings.push(...reviewSet(layout, summaries), ...reviewProof(layout));

  const seenCaptures = new Map<string, number[]>();
  const seenArt = new Map<string, number[]>();
  const usedColors = new Set<string>();
  screens.forEach((screen, index) => {
    const summary = summaries[index];
    const height = num(layout.canvasHeight, 2796);
    for (const node of list(screen.texts)) {
      if (node.hidden || node.rotation || node.textBox || !isRecord(node.richContent)) continue;
      const info = textInfo(node);
      if (!info.text || !isRecord(node.position)) continue;
      const blocks = list(node.richContent.content);
      const lines = blocks.reduce((n, block) =>
        n + 1 + list(block.content).filter(part => part.type === "hardBreak").length, 0);
      const lineHeight = num(node.lineHeight, 1);
      const estimatedBottom = info.y + info.size * num(node.scale, 1) * (1 + (lines - 1) * lineHeight);
      if (info.y < 0 || estimatedBottom > height - height * 0.02)
        findings.push({
          code: "text-edge-risk", severity: "warning", screens: [index],
          message: `Text ${node.id ?? ""} may be clipped. Estimated range ${Math.round(info.y)}–${Math.round(estimatedBottom)} on a ${height}px canvas.`,
          fix: "Inspect the first and last lines against the canvas and nearby artwork. Adjust position or size and render again before presenting.",
        });
    }
    for (const card of list(screen.magnifiers)) {
      const report = (code:string, severity:Severity, message:string, fix:string) =>
        findings.push({code, severity, screens:[index], message:`Magnifier ${card.id}: ${message}`, fix});
      const shot = list(screen.screenshots).find(s => s.id === card.screenshotId);
      const separate = isRecord(card.detachedSource) && card.presentation === "flat" && card.detachedSource.id === card.screenshotId;
      if (!shot && !separate)
        report("missing-anchor","error","No linked device on this screen.","Use a screenshotId from the same screen.");
      const r = card.sourceRegion;
      if (!isRecord(r) || num(r.width)<=0 || num(r.height)<=0 || num(r.x,-1)<0 || num(r.y,-1)<0 ||
          num(r.x)+num(r.width)>1.000001 || num(r.y)+num(r.height)>1.000001)
        report("invalid-crop","error","The crop is empty or outside its source.","Use normalized bounds within 0–1.");
      if (!isRecord(card.position) || !Number.isFinite(card.position.x) || !Number.isFinite(card.position.y) ||
          num(card.scale)<=0 || (card.spotlightWidth!==undefined && num(card.spotlightWidth)<=0) ||
          (card.rotation!==undefined && !Number.isFinite(card.rotation))) {
        report("invalid-geometry","error","Invalid position, rotation, scale or width.","Use finite coordinates and a positive scale and width.");
        continue;
      }
      const x=num(card.position.x), y=num(card.position.y);
      const w=Math.min(4096,num(card.spotlightWidth)*num(card.scale));
      const edge=Math.min(x,width-x);
      if (!card.overflow && (edge<0 || y<0 || y>height || (card.presentation==="perspective" && w>width*1.4 && edge<width*0.1)))
        report("clipped-magnifier","error","Center outside canvas or severe clipping.","Move inward, reduce width or enable intentional overflow.");
      else if (!card.overflow && w/2 > edge + width*0.04)
        report("magnifier-edge","warning","Estimated width extends past the edge.","Inspect the projected edges in the preview.");
      if (w>width*1.05 && !card.overflow)
        report("oversized-magnifier","warning","Wider than the canvas at this scale.","Reduce scale or spotlightWidth.");
      if (shot && !card.hidden && num(card.zIndex, Infinity) < num(shot.zIndex, -Infinity))
        report("magnifier-behind-device", "warning", "The device may cover this detail.", "Inspect overlap and raise the magnifier above the device if needed.");
      const inheritsPose = shot && card.presentation === undefined && !card.detachedSource &&
        (isRecord(shot.model3D) || deviceOf(shot) === "handheld");
      if (shot && (card.presentation === "perspective" || inheritsPose)) {
        if (Math.abs(num(card.rotation))>1)
          report("extra-rotation","warning","Adds rotation to inherited perspective.","Use zero rotation for a parallel card.");
        if (isRecord(shot.position) && Math.abs(x-num(shot.position.x))>width*0.32)
          report("offset-magnifier","warning","Far from the device center.","Inspect alignment against the projected screen at this height.");
      }
    }
    for (const art of list(screen.illustrations)) {
      if (!art.rotation || art.overflow || art.hidden || !isRecord(art.position)) continue;
      const angle=num(art.rotation)*Math.PI/180, c=Math.abs(Math.cos(angle)), s=Math.abs(Math.sin(angle));
      const w=num(art.width)*num(art.scale,1), h=num(art.height)*num(art.scale,1);
      const x=num(art.position.x),y=num(art.position.y);
      if (Math.min(x,width-x)<(w*c+h*s)/2-2 || Math.min(y,height-y)<(w*s+h*c)/2-2)
        findings.push({code:"rotated-artwork-edge",severity:"warning",screens:[index],message:`Rotated artwork ${art.id} may be clipped.`,fix:"Inspect the corners and adjacent screen. Keep intentional crops."});
    }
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
      if (headline.color && background && HEX.test(background) && summary.background === "color" && contrast(headline.color, background) < 3)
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

  const outsideTheme = themeGaps(layout, usedColors);
  if (outsideTheme?.length)
    findings.push({
      code: "stale-theme",
      severity: "warning",
      message: `The theme does not contain colors this design uses: ${outsideTheme.slice(0, 6).join(", ")}. The editor's Theme panel will show other colors than the design.`,
      fix: "Set themeColors with update_layout to the brand colors in use, or recolor the elements.",
    });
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
  "At thumbnail size, what draws the eye first? Compare a linked magnifier with the plain view for feature emphasis as well as legibility. Preserve enough UI to understand the feature.",
  "Can every drawing, logo, card and mascot be moved on its own? Nothing drawn belongs inside a background picture.",
  "Does one quiet element run through the set as a single layer? The gap between screens is intended.",
  "Check each handheld in isolation and beside its neighbors for disconnected fingers, seams, centered callouts and inherited perspective.",
  "Screen 1 states the core value in under two seconds at search-result size (about 300 px tall).",
  "Each headline matches what its capture shows.",
  "Every rating, quote, name, number and logo comes from a source you can name, and logos are official files without extra text, at equal visual size.",
  "Captures stay legible: key UI is not hidden behind artwork, magnifiers or text.",
  "Type scale, alignment and margins are consistent across screens.",
  "Artwork shares one style and sits behind or beside the device, not on top of key UI.",
  "Colors support the brand and preserve the meaning of status colors.",
  "View the full strip and each panel alone. What connects neighboring panels, and what does each add?",
];

export function previewChecks(layout: UnknownRecord, screens?: number[]) {
  const findings = reviewLayout(layout, {brand:[],status:[]}).findings
    .filter(f => f.severity !== "info" && !SET_FINDINGS.has(f.code) && (!screens || !f.screens || f.screens.some(i => screens.includes(i))))
    .sort((a,b)=>Number(b.severity === "error")-Number(a.severity === "error"))
    .slice(0, 3);
  return findings.length ? {reviewHints:findings} : {};
}
