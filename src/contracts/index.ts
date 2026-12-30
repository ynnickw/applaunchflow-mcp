import { z } from "zod";

export const SOCIAL_FORMATS = [
  "og",
  "x_post",
  "instagram_story",
  "instagram_post",
  "x_header",
  "linkedin_banner",
  "play_store_feature",
  "app_store_event_card",
  "app_store_event_details",
  "app_store_header",
  "app_store_search",
  "ad_banner",
  "ad_mobile_banner",
  "ad_tablet_banner_720",
  "ad_tablet_banner_728",
  "ad_mrec",
  "ad_phone_portrait",
  "ad_phone_landscape",
  "ad_fullscreen_landscape",
  "ad_tablet_portrait",
  "ad_tablet_landscape",
] as const;
export type SocialFormat = (typeof SOCIAL_FORMATS)[number];

export const screenshotSelectionSchema = (minimum: number, maximum: number) =>
  z
    .array(z.string().min(1))
    .min(
      minimum,
      `Select at least ${minimum} screenshot${minimum === 1 ? "" : "s"}`,
    )
    .max(maximum, `Select no more than ${maximum} screenshots`)
    .refine((paths) => new Set(paths).size === paths.length, {
      message: "Duplicate screenshot selections are not allowed",
    });

export function translationTargetsSchema(codes: [string, ...string[]]) {
  return z
    .array(z.enum(codes))
    .min(1, "At least one target language is required")
    .max(codes.length, "Too many target languages")
    .refine((languages) => new Set(languages).size === languages.length, {
      message: "Duplicate target languages are not allowed",
    });
}

export const campaignGoals = [
  "App launch",
  "Feature announcement",
  "App update",
  "Customer review",
  "Promotion",
] as const;

export const creativeBriefSchema = z.string().trim().max(500);
export const listingLanguageSchema = z
  .string()
  .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/);
export const campaignBriefSchema = z
  .object({ goal: z.enum(campaignGoals), brief: z.string().max(500) })
  .refine(
    (value) => value.goal === "App launch" || Boolean(value.brief.trim()),
    { message: "Describe the campaign for this goal.", path: ["brief"] },
  );
export const copyAngleSchema = z.enum(["benefit", "feature", "action"]);
export const MAX_SUGGESTION_EXCLUSIONS = 400;
export const keywordTextSchema = z.string().trim().min(1).max(100);
export const keywordExclusionsSchema = z
  .array(keywordTextSchema)
  .max(MAX_SUGGESTION_EXCLUSIONS);
export const PROMO_VIDEO_CANDIDATE_COUNT = 3;
export const DEVICE_ONLY_MAX_SCREENS = 10;

export function promoSelectionFields(path: z.ZodType<string>) {
  const uniqueScreenshotPathsSchema = z
    .array(path)
    .min(1)
    .max(10)
    .refine((paths) => new Set(paths).size === paths.length, {
      message: "Duplicate screenshot selections are not allowed",
    });

  const uniqueScreenshotIndicesSchema = z
    .array(z.number().int().min(0).max(49))
    .min(1)
    .max(10)
    .refine((indices) => new Set(indices).size === indices.length, {
      message: "Duplicate screenshot selections are not allowed",
    });

  return {
    message: z.string().max(4000).optional(),
    selectedScreenshotPaths: uniqueScreenshotPathsSchema.optional(),
    selectedScreenshotIndices: uniqueScreenshotIndicesSchema.optional(),
  };
}
export function validatePromoSelection(
  value: {
    selectedScreenshotPaths?: string[];
    selectedScreenshotIndices?: number[];
  },
  context: z.RefinementCtx,
) {
  if (value.selectedScreenshotPaths && value.selectedScreenshotIndices) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["selectedScreenshotPaths"],
      message: "Select screenshots by path or index, not both",
    });
  }
}

export const savedRevisionSchema = z
  .string()
  .min(1)
  .max(100)
  .describe(
    "The revision returned by the read this save is based on. The save is rejected with 409 when the saved version has changed since.",
  );

const displayUrl = z
  .string()
  .url()
  .refine((value) => {
    const url = new URL(value);
    return (
      ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    );
  });
export const projectListItemSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  platform: z.string().optional(),
  category: z.string().optional(),
  updatedAt: z.string().optional(),
  iconUrl: displayUrl.optional(),
  projectUrl: displayUrl,
});
export const projectListSchema = z.object({
  projects: z.array(projectListItemSchema),
});
export type ProjectListItem = z.infer<typeof projectListItemSchema>;

export const assetKindSchema = z.enum([
  "screenshots",
  "appIcon",
  "recordings",
  "illustrations",
  "backgrounds",
  "panoramas",
  "fonts",
  "promoMedia",
]);
export const assetListItemSchema = z.object({
  path: z
    .string()
    .min(1)
    .refine(
      (path) =>
        !/[\\\\%?#:]/.test(path) &&
        path.split("/").every((part) => part && part !== "." && part !== ".."),
    ),
  name: z.string(),
  kind: assetKindSchema,
  mediaType: z.enum(["image", "video", "audio", "font"]),
  deviceType: z.enum(["mobile", "tablet", "desktop", "watch"]).optional(),
  platform: z.enum(["ios", "android"]).optional(),
  previewUrl: displayUrl.optional(),
});
export const assetListSchema = z.object({
  projectId: z.string().uuid(),
  assets: z.array(assetListItemSchema),
  truncated: z.boolean(),
});
export type AssetListItem = z.infer<typeof assetListItemSchema>;
export type AssetList = z.infer<typeof assetListSchema>;
export type AssetKind = z.infer<typeof assetKindSchema>;

export const MAX_ASSET_UPLOAD_BYTES = 25 * 1024 * 1024;
const imageTypes = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
};
const videoTypes = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  m4v: "video/x-m4v",
};
const audioTypes = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  flac: "audio/flac",
};
const fontTypes = {
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
};

export function assetUploadTypes(kind: AssetKind): Record<string, string> {
  if (kind === "fonts") return fontTypes;
  if (kind === "recordings") return videoTypes;
  if (kind === "promoMedia")
    return { ...imageTypes, ...videoTypes, ...audioTypes };
  return imageTypes;
}
export function assetUploadAccept(kind: AssetKind): string {
  return Object.keys(assetUploadTypes(kind))
    .map((ext) => `.${ext}`)
    .join(",");
}
export const assetUploadRequestSchema = z.object({
  projectId: z.string().uuid(),
  kind: assetKindSchema,
  filename: z
    .string()
    .min(1)
    .max(180)
    .refine(
      (name) =>
        !/[\\/\u0000-\u001f%?#:]/.test(name) && name !== "." && name !== "..",
    ),
  sizeBytes: z.number().int().positive().max(MAX_ASSET_UPLOAD_BYTES),
  contentType: z.string().min(1),
  deviceType: z.enum(["mobile", "tablet", "desktop", "watch"]).optional(),
  platform: z.enum(["ios", "android"]).optional(),
});
export type AssetUploadRequest = z.infer<typeof assetUploadRequestSchema>;
// EXTERNAL(zod): Zod 4 requires jitless: true for no-eval parsing; Zod 3 accepts empty path and ignores jitless.
const portableParseOptions = { jitless: true, path: [] };
type AssetUploadMetadata = {
  projectId: string;
  filename: string;
  contentType: string;
  deviceType?: AssetUploadRequest["deviceType"];
  platform?: AssetUploadRequest["platform"];
  fileType?:
    | "logo"
    | "recording-library"
    | "illustration"
    | "background"
    | "panorama"
    | "font"
    | "promo-media";
};

export function assetUploadMetadata(
  value: AssetUploadRequest,
): AssetUploadMetadata {
  const input = assetUploadRequestSchema.parse(value, portableParseOptions);
  const ext = input.filename.split(".").pop()?.toLowerCase() || "";
  const mime = assetUploadTypes(input.kind)[ext];
  if (!mime || input.contentType !== mime)
    throw new Error("Unsupported file type for this asset category");
  const common = {
    projectId: input.projectId,
    filename: input.filename,
    contentType: mime,
  };
  if (input.kind === "screenshots") {
    if (!input.deviceType || !input.platform)
      throw new Error("Choose a screenshot device and platform");
    return {
      ...common,
      deviceType: input.deviceType,
      platform: input.platform,
    };
  }
  const fileType = {
    appIcon: "logo",
    recordings: "recording-library",
    illustrations: "illustration",
    backgrounds: "background",
    panoramas: "panorama",
    fonts: "font",
    promoMedia: "promo-media",
  } as const;
  return { ...common, fileType: fileType[input.kind] };
}

export const assetUploadGrantSchema = z.object({
  projectId: z.string().uuid(),
  path: assetListItemSchema.shape.path,
  uploadUrl: displayUrl,
});
export type AssetUploadGrant = z.infer<typeof assetUploadGrantSchema>;

export function validateAssetUploadGrant(
  value: unknown,
  request: AssetUploadRequest,
  localOrigin?: string,
): AssetUploadGrant {
  const grant = assetUploadGrantSchema.parse(value, portableParseOptions);
  const metadata = assetUploadMetadata(request);
  const folders = {
    logo: "logo",
    "recording-library": "mockups",
    illustration: "illustrations",
    background: "backgrounds",
    panorama: "panorama",
    font: "fonts",
    "promo-media": "promo-media",
  };
  const folder = metadata.fileType
    ? folders[metadata.fileType]
    : `${metadata.deviceType}/${metadata.platform}`;
  const url = new URL(grant.uploadUrl);
  const local = localOrigin ? new URL(localOrigin) : undefined;
  const allowedLocal =
    local &&
    ["127.0.0.1", "localhost"].includes(local.hostname) &&
    (url.origin === local.origin ||
      (url.protocol === "http:" &&
        ["127.0.0.1", "localhost"].includes(url.hostname) &&
        url.port === "54321"));
  if (
    grant.projectId !== request.projectId ||
    !grant.path.startsWith(`${folder}/`) ||
    grant.path.slice(folder.length + 1).includes("/") ||
    (!allowedLocal &&
      url.origin !== "https://ubvbpgodmmitzutgshzu.supabase.co") ||
    url.hash ||
    url.username ||
    url.password ||
    decodeURIComponent(url.pathname) !==
      `/storage/v1/object/upload/sign/screenshots/${request.projectId}/${grant.path}` ||
    !url.searchParams.get("token")
  )
    throw new Error("Invalid upload destination");
  return grant;
}

const directionId = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .describe("Use the ID from the gallery directions returned by {}.");
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const colorMap = z.record(hex, hex);
const asset = (folder: string) =>
  z
    .string()
    .max(1024)
    .refine(
      (s) =>
        (!folder || s.startsWith(folder + "/")) &&
        s === s.trim() &&
        !/[:?#%\\\x00-\x1f]/.test(s) &&
        s.split("/").every((p) => p && p !== "." && p !== ".."),
      `Use a project-relative ${folder}/ path from the asset tools, without a URL or query.`,
    );

const focus = z
  .strictObject({
    x: z.number().min(0).lt(1),
    y: z.number().min(0).lt(1),
    width: z.number().positive().max(1),
    height: z.number().positive().max(1),
  })
  .refine(
    (r) => r.x + r.width <= 1 && r.y + r.height <= 1,
    "Keep the focus rectangle inside the source image.",
  );

export const screenshotCapture = asset("").refine(
  (path) => /^(mobile|tablet|desktop)\/(?:android\/|ios\/)?[^/]+$/.test(path),
  "Use the capture path for the selected device.",
);
const color = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .optional();
const artworkBinding = z.union([
  asset("illustrations"),
  z.strictObject({
    sharedPath: asset("")
      .refine((s) => !s.startsWith("illustrations/"))
      .describe("storagePath from list_illustrations source shared"),
    primaryColor: color,
  }),
  z.strictObject({ annotationId: z.string().min(1), primaryColor: color }),
  z.strictObject({ curatedElementId: z.string().min(1), primaryColor: color }),
]);

const panel = z.strictObject({
  panel: z
    .number()
    .int()
    .min(1)
    .max(5)
    .describe(
      "One-based panel number from the direction brief. Array order sets output order.",
    ),
  sources: z
    .array(screenshotCapture)
    .max(2)
    .optional()
    .describe(
      "Project-relative capture paths for this target in device order, including detached spotlights.",
    ),
  copy: z
    .array(z.string().trim().min(1).max(500))
    .max(8)
    .optional()
    .describe(
      "One string per text block, in brief order. Use newline characters for deliberate line breaks.",
    ),
  titleScale: z
    .number()
    .min(0.7)
    .max(1.15)
    .optional()
    .describe(
      "Scale this panel's title text after checking fit, e.g. 0.9 for 10% smaller. Defaults to 1.",
    ),
  artwork: z
    .record(z.string().regex(/^[a-z][a-z0-9-]*$/), artworkBinding)
    .optional()
    .describe(
      "Map the brief's named artwork slots to project illustration paths, sharedPath, annotationId or curatedElementId from the dashboard.",
    ),
  focus: focus
    .optional()
    .describe(
      "For spotlight panels only. Normalized top-left x,y and width,height measured on the source capture.",
    ),
});

export const galleryCompositionSchema = z.strictObject({
  direction: directionId,
  panels: z.array(panel).min(1).max(10),
  colors: colorMap
    .optional()
    .describe(
      'Replace colors from the brief\'s palette across all panels, e.g. {"#153f30":"#153168"}.',
    ),
  titleFont: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .describe(
      "Optional title font family from list_fonts. Check weights and re-preview.",
    ),
});
