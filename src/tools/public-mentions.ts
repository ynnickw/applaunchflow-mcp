import { fetchRemoteAsset, readResponseWithLimit } from "./assets.js";

export type Mention = { title: string; heading?: string; logo?: string; link?: string };

const PROOF_HEADING =
  /\b(as (seen|featured) (in|on)|(featured|mentioned) (in|on|by)|in the (press|news|media)|press (coverage|mentions|reviews?)|recognition|awards?|trusted by|works with|partners|bekannt aus|vu dans|visto en)\b|^(media|press|presse)( (&|and|und) \w+)?( [|–-].*)?$/i;
const PRESS_LINK = /\/(press|presse|media|newsroom|about\/press)\/?$/i;
const LOGO_HEADING =
  /\b((seen|featured|mentioned) (in|on|by)|in the (press|news|media)|recognition|trusted by|works with|bekannt aus|vu dans|visto en)\b/i;
const HOUSEKEEPING = /^image$|privacy|terms|support|help|contact|subscri|cookie|data processing|press ?kit|brand assets/i;
const PROOF_IMAGE = /\b(featured (in|on|by)|as seen|works with)\b/i;
const NOT_PROOF =
  /app[-_ ]?store|google[-_ ]?play|play[-_ ]?store|screenshot|testflight|instagram|linkedin|facebook|youtube|tiktok|discord|(^|[^a-z])(star|arrow|icon|chevron|quote)s?([^a-z]|$)/i;
const NOT_PUBLISHER =
  /(^|\.)(apple|google|facebook|instagram|tiktok|x|twitter|youtube|linkedin|discord|reddit|linktr)\.(com|ee)$/i;
const PAGE_BYTES = 3 * 1024 * 1024;
const ZONE_LENGTH = 40_000;
const LOGO_ROW_LENGTH = 8_000;
const MAX_MENTIONS = 12;

const decode = (value: string) =>
  value
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&#(\d{1,6});/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

function attribute(attributes: string, name: string): string {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(attributes);
  return decode(match?.[1] ?? match?.[2] ?? "");
}

function absolute(value: string, base: string): URL | undefined {
  if (!value || !URL.canParse(value, base)) return undefined;
  const url = new URL(value, base);
  return url.protocol === "https:" ? url : undefined;
}

const fileName = (url: URL) =>
  (url.pathname.split("/").pop() ?? "").replace(/%20/g, " ").replace(/\.\w+$/, "").replace(/^[0-9a-f]{24}_/, "");

export function readMentions(html: string, base: string): { mentions: Mention[]; pressPage?: string } {
  const host = new URL(base).hostname.replace(/^www\./, "");
  const isOwn = (url: URL) => url.hostname === host || url.hostname.endsWith(`.${host}`);
  const page = html.replace(/<!--[\s\S]*?-->|<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, " ");
  const mentions = new Map<string, Mention>();
  let pressPage: string | undefined;
  let zone: { heading: string; start: number; end: number } | undefined;
  let anchor: { link?: string; text: string } | undefined;
  let title: string | undefined;
  let inTitle = false;
  const add = (mention: Mention) => {
    if (!mention.title || HOUSEKEEPING.test(mention.title)) return;
    const key = mention.link ?? mention.logo ?? mention.title;
    const known = mentions.get(key);
    mentions.set(key, known ? { ...known, title: mention.title, logo: known.logo ?? mention.logo } : mention);
  };
  for (const token of page.matchAll(/<(\/?)([a-z][a-z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/gi)) {
    const [, closing, rawTag, attributes = "", rawText] = token;
    const tag = rawTag?.toLowerCase();
    if (zone && token.index > zone.end) zone = undefined;
    if (rawText !== undefined) {
      const text = decode(rawText);
      if (inTitle) title = text;
      else if (anchor) anchor.text += ` ${text}`;
      else if (text.length > 2 && text.length <= 80 && PROOF_HEADING.test(text))
        zone = { heading: text, start: token.index, end: token.index + ZONE_LENGTH };
      continue;
    }
    if (tag === "title") {
      inTitle = !closing && title === undefined;
      if (closing && !zone && title && PROOF_HEADING.test(title)) zone = { heading: title, start: token.index, end: page.length };
      continue;
    }
    if (closing) {
      if (tag === "section") zone = undefined;
      if (tag === "a" && anchor) {
        const text = decode(anchor.text);
        if (zone && anchor.link && text.length > 1 && text.length <= 200)
          add({ title: text, heading: zone.heading, link: anchor.link });
        anchor = undefined;
      }
      continue;
    }
    if (tag === "section") {
      const label = attribute(attributes, "aria-label");
      if (PROOF_HEADING.test(label)) zone = { heading: label, start: token.index, end: token.index + ZONE_LENGTH };
    } else if (tag === "footer" || ((tag === "h1" || tag === "h2") && zone && zone.end < page.length && !anchor)) {
      zone = undefined;
    } else if (tag === "a") {
      const url = absolute(attribute(attributes, "href"), base);
      if (url && isOwn(url) && PRESS_LINK.test(url.pathname)) pressPage ??= url.origin + url.pathname;
      anchor = { link: url && !isOwn(url) && !NOT_PUBLISHER.test(url.hostname) ? url.href : undefined, text: "" };
    } else if (tag === "img") {
      const alt = attribute(attributes, "alt");
      const url = absolute(attribute(attributes, "src") || attribute(attributes, "data-src"), base);
      const inLogoRow =
        zone && (anchor?.link || (LOGO_HEADING.test(zone.heading) && token.index - zone.start < LOGO_ROW_LENGTH));
      if (!url || (!inLogoRow && !PROOF_IMAGE.test(alt))) continue;
      const name = alt || fileName(url);
      if (NOT_PROOF.test(name) || NOT_PROOF.test(fileName(url))) continue;
      add({
        title: name,
        ...(zone ? { heading: zone.heading } : {}),
        logo: url.href,
        ...(anchor?.link ? { link: anchor.link } : {}),
      });
    }
  }
  return { mentions: [...mentions.values()].slice(0, MAX_MENTIONS), pressPage };
}

async function readPage(url: string) {
  const { response, finalUrl } = await fetchRemoteAsset(url, "text/html");
  if (!response.ok || !/html/i.test(response.headers.get("content-type") ?? "")) {
    await response.body?.cancel();
    return undefined;
  }
  return readMentions((await readResponseWithLimit(response, PAGE_BYTES)).toString("utf8"), finalUrl.href);
}

export async function findPublicMentions(website: string): Promise<Mention[]> {
  const home = await readPage(website.replace(/^http:/i, "https:"));
  if (!home) return [];
  const press = home.pressPage ? await readPage(home.pressPage).catch(() => undefined) : undefined;
  const mentions = new Map(
    [...(press?.mentions ?? []), ...home.mentions].map((mention) => [mention.link ?? mention.logo, mention]),
  );
  return [...mentions.values()].slice(0, MAX_MENTIONS);
}
