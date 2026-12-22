import type { AppLaunchFlowClient } from "../client/api.js";
import {
  imageSize,
  reviewLayout,
  VISUAL_CHECKLIST,
  type DesignFinding,
} from "./design-review.js";

type Doc = Record<string, unknown>;

export interface DraftFacts {
  warnings?: string[];
  assetIssues?: string[];
  clientLayout?: unknown;
}

const MAX_IMAGES = 20;
const CAPTURE_HEADER_BYTES = 65_536;
const BRAND_COLORS = [
  "primary",
  "secondary",
  "accent",
  "background",
  "text",
  "dark",
];
const THEME_COLORS = [
  "primary",
  "secondary",
  "accent",
  "background",
  "text",
  "textSecondary",
];

function record(value: unknown): Doc | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Doc)
    : undefined;
}

function records(value: unknown): Doc[] {
  return Array.isArray(value)
    ? value.filter((item): item is Doc => Boolean(record(item)))
    : [];
}

function colors(source: Doc | undefined, keys: string[]) {
  return keys.flatMap((key) =>
    typeof source?.[key] === "string" ? [source[key] as string] : [],
  );
}

async function captureSize(url: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(8000);
  const response = await fetch(url, {
    headers: { Range: `bytes=0-${CAPTURE_HEADER_BYTES - 1}` },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  const reader = response.ok ? response.body?.getReader() : undefined;
  if (!reader) return undefined;
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < CAPTURE_HEADER_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.length;
  }
  await reader.cancel().catch(() => undefined);
  return imageSize(Buffer.concat(chunks));
}

async function softImages(
  clientLayout: unknown,
  device: string,
  signal?: AbortSignal,
): Promise<DesignFinding[]> {
  const images = new Map<string, { screens: number[]; shownWidth?: number }>();
  const minimum = device === "tablet" ? 1500 : 1000;
  records(record(clientLayout)?.screens).forEach((screen, index) => {
    const add = (url: unknown, shownWidth?: number) => {
      if (typeof url !== "string" || !/^https?:\/\//.test(url)) return;
      const known = images.get(url);
      images.set(url, {
        screens: [...new Set([...(known?.screens ?? []), index])],
        shownWidth: shownWidth && Math.max(shownWidth, known?.shownWidth ?? 0),
      });
    };
    for (const { signedUrl } of records(screen.screenshots)) add(signedUrl);
    for (const art of records(screen.illustrations))
      if (!art.hidden && typeof art.width === "number")
        add(art.signedUrl, art.width * (typeof art.scale === "number" ? art.scale : 1));
  });
  const captures = new Map<string, number[]>();
  const artwork: DesignFinding[] = [];
  await Promise.all(
    [...images].slice(0, MAX_IMAGES).map(async ([url, { screens, shownWidth }]) => {
      const size = await captureSize(url, signal).catch(() => undefined);
      if (!size) return;
      if (shownWidth === undefined) {
        const label = `${size.width}x${size.height}`;
        if (Math.min(size.width, size.height) < minimum)
          captures.set(label, [...new Set([...(captures.get(label) ?? []), ...screens])].sort((x, y) => x - y));
      } else if (size.width * 1.5 < shownWidth)
        artwork.push({
          code: "low-resolution-artwork",
          severity: "warning",
          screens,
          message: `An image or logo is ${size.width}px wide but shown at ${Math.round(shownWidth)}px, so it will look soft.`,
          fix: "Use a larger official file or an SVG, or show it smaller.",
        });
    }),
  );
  return [
    ...[...captures].map(([label, screens]) => ({
      code: "low-resolution-capture",
      severity: "warning" as const,
      screens,
      message: `${screens.length === 1 ? "The capture is" : "The captures are"} ${label}px and may look soft in the store.`,
      fix: "Capture again on a current device or simulator at native resolution.",
    })),
    ...artwork,
  ];
}

export async function reviewDraft(
  client: AppLaunchFlowClient,
  projectId: string,
  doc: Doc,
  device: string,
  facts: DraftFacts,
  signal?: AbortSignal,
) {
  const [profile, soft] = await Promise.all([
    client
      .getDesignProfile(projectId)
      .then((result) => record(result.profile))
      .catch(() => undefined),
    softImages(facts.clientLayout, device, signal),
  ]);
  const brand = record(profile?.brand);
  const theme = record(doc.themeColors);
  const palette = {
    brand: brand ? colors(brand, BRAND_COLORS) : colors(theme, THEME_COLORS),
    status: Array.isArray(brand?.statusColors)
      ? brand.statusColors.filter(
          (color): color is string => typeof color === "string",
        )
      : [],
  };
  const review = reviewLayout(doc, palette, {
    serverWarnings: facts.warnings,
    assetIssues: facts.assetIssues,
  });
  const findings = [...review.findings, ...soft];
  const count = (severity: DesignFinding["severity"]) =>
    findings.filter((finding) => finding.severity === severity).length;
  const counts = {
    errors: count("error"),
    warnings: count("warning"),
    info: count("info"),
  };
  return {
    verdict: counts.errors
      ? "fix-first"
      : counts.warnings
        ? "needs-polish"
        : "ready-for-visual-review",
    counts,
    findings,
    screens: review.screens,
    palette: {
      source: brand ? "design-profile" : theme ? "design-theme" : "none",
      ...palette,
    },
    colorsUsed: review.colorsUsed,
    visualChecklist: VISUAL_CHECKLIST,
  };
}
