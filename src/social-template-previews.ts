import type { SocialFormat } from "./contracts/index.js";
import {
  buildGalleryUrl,
  type GalleryUrlOptions,
} from "./template-previews.js";

export { SOCIAL_FORMATS, type SocialFormat } from "./contracts/index.js";

export function buildSocialTemplateGalleryUrl(
  baseUrl: string,
  { format, ...options }: GalleryUrlOptions & { format?: SocialFormat } = {},
): string {
  return buildGalleryUrl(baseUrl, { kind: "social", format }, options);
}
