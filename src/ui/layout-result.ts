import { createHash } from "node:crypto";
import { versionWidgetResourceUri } from "./widget-metadata.js";

// Hosts cache resource documents by URI. Advance this when the result UI
// contract changes so new saves cannot reuse an obsolete thumbnail bundle.
export const LAYOUT_RESULT_URI = versionWidgetResourceUri(
  "ui://applaunchflow/layout-result-v10.html",
);

export type LayoutResultMode = "current" | "edit";

function hasRenderableScreens(layout: unknown): layout is Record<string, unknown> {
  if (!layout || typeof layout !== "object") return false;
  const screens = (layout as { screens?: unknown }).screens;
  return Array.isArray(screens) && screens.length > 0;
}

type RawTranslationLayouts = {
  variant_id?: string | null;
  variantId?: string | null;
  language?: string | null;
  mobile_layout?: unknown;
  mobileLayout?: unknown;
  tablet_layout?: unknown;
  tabletLayout?: unknown;
  desktop_layout?: unknown;
  desktopLayout?: unknown;
  format_layouts?: Record<string, unknown> | null;
  formatLayouts?: Record<string, unknown> | null;
};

export function hasAnyRenderableScreenshotLayout(raw: unknown): boolean {
  if (!raw || typeof raw !== "object") return false;
  const record = raw as RawTranslationLayouts;
  if (
    hasRenderableScreens(record.mobile_layout ?? record.mobileLayout) ||
    hasRenderableScreens(record.tablet_layout ?? record.tabletLayout) ||
    hasRenderableScreens(record.desktop_layout ?? record.desktopLayout)
  ) {
    return true;
  }
  const formats = record.format_layouts ?? record.formatLayouts;
  if (formats && typeof formats === "object") {
    return Object.values(formats).some((layout) => hasRenderableScreens(layout));
  }
  return false;
}

/** Only the private widget metadata receives the signed screenshot layout URLs. */
export function screenshotResultMetadata(
  raw: unknown,
  options: {
    projectId: string;
    variantId?: string;
    language?: string;
    editorUrl: string;
    mode?: LayoutResultMode;
  },
) {
  if (!raw || typeof raw !== "object") return undefined;
  const record = raw as RawTranslationLayouts;
  const layouts: Record<string, unknown> = {};
  const mobile = record.mobile_layout ?? record.mobileLayout;
  const tablet = record.tablet_layout ?? record.tabletLayout;
  const desktop = record.desktop_layout ?? record.desktopLayout;
  if (hasRenderableScreens(mobile)) layouts.mobile = mobile;
  if (hasRenderableScreens(tablet)) layouts.tablet = tablet;
  if (hasRenderableScreens(desktop)) layouts.desktop = desktop;
  const formats = record.format_layouts ?? record.formatLayouts;
  if (formats && typeof formats === "object") {
    for (const [formatId, layout] of Object.entries(formats)) {
      if (hasRenderableScreens(layout)) {
        layouts[formatId] = layout;
      }
    }
  }
  if (!Object.keys(layouts).length) return undefined;
  return {
    layoutResult: {
      ...(options.mode === "current" ? { mode: "current" as const } : {}),
      projectId: options.projectId,
      variantId:
        options.variantId ||
        record.variant_id ||
        record.variantId ||
        "default",
      language: options.language || record.language || "en",
      revision: createHash("sha256")
        .update(JSON.stringify(layouts))
        .digest("hex"),
      editorUrl: options.editorUrl,
      layouts,
    },
  };
}

/** Only the private widget metadata receives the signed saved-layout URLs. */
export function graphicsResultMetadata(
  saved: {
    variantId?: string;
    language?: string;
    graphics?: Array<{ format: string; layout: unknown }>;
  },
  projectId: string,
  formats: string[],
  editorUrl: string,
  mode: LayoutResultMode = "edit",
) {
  const layouts = Object.fromEntries(
    formats.flatMap((format) => {
      const graphic = saved.graphics?.find((item) => item.format === format);
      return graphic?.layout ? [[format, graphic.layout]] : [];
    }),
  );
  if (!saved.variantId || Object.keys(layouts).length !== new Set(formats).size)
    return undefined;
  return {
    layoutResult: {
      kind: "graphics",
      ...(mode === "current" ? { mode: "current" as const } : {}),
      projectId,
      variantId: saved.variantId,
      language: saved.language || "en",
      revision: createHash("sha256")
        .update(JSON.stringify(layouts))
        .digest("hex"),
      editorUrl,
      layouts,
    },
  };
}
