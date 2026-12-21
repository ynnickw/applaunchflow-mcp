import { createHash } from "node:crypto";
import { versionWidgetResourceUri } from "./widget-metadata.js";

export const LAYOUT_RESULT_URI = versionWidgetResourceUri(
  "ui://applaunchflow/layout-result-v11.html",
);

export type LayoutResultMode = "current" | "edit";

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
