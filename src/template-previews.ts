export const TEMPLATE_PREVIEW_DEVICE_TYPES = [
  "phone",
  "tablet",
  "desktop",
] as const;

export type TemplatePreviewDeviceType =
  (typeof TEMPLATE_PREVIEW_DEVICE_TYPES)[number];

export function isTemplatePreviewDeviceType(
  value: string,
): value is TemplatePreviewDeviceType {
  return (
    TEMPLATE_PREVIEW_DEVICE_TYPES as readonly string[]
  ).includes(value);
}

export function isSafeTemplateId(templateId: string): boolean {
  return /^[a-z0-9-]+$/i.test(templateId);
}

export function buildTemplatePreviewPath(
  templateId: string,
  deviceType: TemplatePreviewDeviceType,
): string {
  return `/template-examples/${deviceType}/${templateId}.png`;
}

export function buildTemplatePreviewUrl(
  baseUrl: string,
  templateId: string,
  deviceType: TemplatePreviewDeviceType,
): string {
  return new URL(buildTemplatePreviewPath(templateId, deviceType), baseUrl).toString();
}

export function buildTemplatePreviewResourceUri(
  templateId: string,
  deviceType: TemplatePreviewDeviceType,
): string {
  return `applaunchflow://templates/${encodeURIComponent(templateId)}/preview/${deviceType}`;
}

export interface GalleryUrlOptions {
  templateIds?: string[];
  selectedTemplateId?: string;
  title?: string;
  generationId?: string;
  catalogKey?: string;
  applySelection?: boolean;
  paletteMode?: "v1" | "v2";
}

export function buildGalleryUrl(
  baseUrl: string,
  target: Record<string, string | undefined>,
  options: GalleryUrlOptions,
): string {
  const url = new URL("/template-gallery", baseUrl);
  const personalized = options.generationId && options.catalogKey;
  const params = {
    ...target,
    ids: options.templateIds?.join(","),
    selected: options.selectedTemplateId,
    palette: personalized && options.selectedTemplateId ? options.paletteMode : undefined,
    title: options.title,
    generationId: personalized ? options.generationId : undefined,
    catalogKey: personalized ? options.catalogKey : undefined,
    action: options.applySelection ? "apply" : undefined,
  };
  for (const [name, value] of Object.entries(params)) {
    if (value) url.searchParams.set(name, value);
  }
  return url.toString();
}

export function buildTemplateGalleryUrl(
  baseUrl: string,
  {
    deviceType,
    ...options
  }: GalleryUrlOptions & { deviceType?: TemplatePreviewDeviceType } = {},
): string {
  return buildGalleryUrl(baseUrl, { device: deviceType }, options);
}

export function decorateTemplatePayload<T extends { templates: Array<{ id: string }> }>(
  payload: T,
) {
  return {
    ...payload,
    templates: payload.templates.map((template) => ({
      ...template,
      previewResourceUris: Object.fromEntries(
        TEMPLATE_PREVIEW_DEVICE_TYPES.map((deviceType) => [
          deviceType,
          buildTemplatePreviewResourceUri(template.id, deviceType),
        ]),
      ),
    })),
  };
}
