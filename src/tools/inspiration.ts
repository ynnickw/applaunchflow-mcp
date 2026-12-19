import { renderSet } from "./inspiration-strip.js";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { deviceExample, inspirationRanker } from "./inspiration-ranking.js";
import generated from "../resources/inspiration-catalog.generated.json" with { type: "json" };
import { ToolInputError } from "../telemetry.js";
import { fail } from "./utils.js";
import sharp from "sharp";
import { buildTemplatePreviewUrl, type TemplatePreviewDeviceType } from "../template-previews.js";

interface InspirationApp {
  id: string;
  name: string;
  developer: string;
  category: string;
  tags: string[];
  templateId: string;
  orientation: string;
  icon: string;
  screens: string[];
  note?: string;
  award?: { year: number; category: string };
  chart?: { type: string; rank: number };
}
interface Guidance {
  label: string;
  guidance: string;
}
interface TemplateLesson {
  id: string;
  name: string;
  description: string;
  categories: string[];
  styles: string[];
  lesson: string;
}
interface InspirationCatalog {
  formatVersion: number;
  version: string;
  storefront: string;
  imageHost: string;
  categories: Record<string, Guidance>;
  styles: Record<string, Guidance>;
  templates: TemplateLesson[];
  apps: InspirationApp[];
}

// EXTERNAL(typescript): Inferred JSON module type is too large to check structurally against the interface.
export const INSPIRATION = generated as unknown as InspirationCatalog;
const CATEGORY_IDS = Object.keys(INSPIRATION.categories) as [string, ...string[]];
const STYLE_IDS = Object.keys(INSPIRATION.styles) as [string, ...string[]];
const appsById = new Map(INSPIRATION.apps.map((app) => [app.id, app]));
const templatesById = new Map(INSPIRATION.templates.map((t) => [t.id, t]));
const IMAGE_HOST = "https://is1-ssl.mzstatic.com/image/thumb/";
const LIBRARY_URL = "https://www.applaunchflow.com/inspiration?app=";

const CATEGORY_HINTS: Record<string, string[]> = {
  wellness: ["health", "wellness", "sleep", "longevity", "biological", "biomarker", "biomarkers", "lab", "labs", "blood", "age", "aging", "meditation", "mindful", "mindfulness", "mental", "therapy", "journal", "habit", "habits", "nutrition", "diet", "food", "calm", "selfcare", "self-care", "period", "cycle", "medical", "doctor", "symptom"],
  fitness: ["fitness", "workout", "workouts", "run", "running", "gym", "exercise", "training", "steps", "cycling", "yoga", "strength", "heart", "activity", "sport", "sports", "coach", "recovery"],
  finance: ["finance", "money", "budget", "bank", "banking", "invest", "investing", "stocks", "crypto", "expense", "expenses", "savings", "tax", "payment", "payments", "wallet", "bills"],
  productivity: ["productivity", "task", "tasks", "todo", "notes", "calendar", "planner", "focus", "email", "document", "documents", "scanner", "work", "team", "project"],
  education: ["education", "learn", "learning", "language", "languages", "study", "school", "course", "courses", "quiz", "kids", "math", "reading", "flashcards"],
  ai: ["ai", "assistant", "chatbot", "chat", "gpt", "llm", "agent", "generator", "generative"],
  games: ["game", "games", "puzzle", "puzzles", "play", "player", "arcade", "rpg", "strategy", "casual"],
  dating: ["dating", "date", "relationship", "relationships", "couple", "couples", "love", "match"],
  social: ["social", "community", "friends", "messaging", "messenger", "network", "share", "creator"],
  shopping: ["shopping", "shop", "store", "ecommerce", "commerce", "deals", "fashion", "marketplace", "retail", "grocery"],
  travel: ["travel", "trip", "trips", "flight", "flights", "hotel", "booking", "map", "maps", "navigation", "vacation"],
  "photo-video": ["photo", "photos", "camera", "video", "videos", "editor", "editing", "filter", "filters"],
  music: ["music", "song", "songs", "podcast", "podcasts", "audio", "playlist", "radio", "instrument"],
  weather: ["weather", "forecast", "rain", "climate", "storm"],
  utilities: ["utility", "utilities", "widget", "widgets", "vpn", "password", "battery", "tool", "tools", "cleaner"],
  developer: ["developer", "code", "coding", "terminal", "git", "api", "programming"],
  design: ["design", "drawing", "draw", "sketch", "art", "font", "fonts", "creative"],
  lifestyle: ["lifestyle", "home", "recipe", "recipes", "cooking", "plants", "pets", "pet", "family"],
  entertainment: ["entertainment", "movies", "movie", "tv", "streaming", "books", "comics"],
};
const STYLE_HINTS: Record<string, string[]> = {
  illustrated: ["illustrated", "illustration", "illustrations", "character", "characters", "mascot", "drawn"],
  "dark-mode": ["dark", "night", "black"],
  minimalist: ["minimal", "minimalist", "clean", "simple", "calm", "quiet", "clinical"],
  gradients: ["gradient", "gradients", "colorful", "vibrant"],
  typography: ["typography", "type", "headline", "bold", "editorial", "serif"],
  cinematic: ["cinematic", "photo", "photography", "lifestyle", "atmosphere"],
  "3d": ["3d", "angled", "perspective", "depth", "tilted"],
  panoramic: ["panorama", "panoramic", "continuous", "spanning"],
  handheld: ["hand", "hands", "handheld", "holding"],
};

const STOPWORDS = new Set(["and", "the", "for", "with", "app", "apps", "your", "you", "that", "this", "from", "into", "are", "our", "its", "all", "new", "more", "but", "not", "can", "get", "use", "like", "premium", "modern", "look", "style", "screenshots", "screenshot"]);

const STYLE_WORDS = new Set(Object.values(STYLE_HINTS).flat());

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9+-]+/)
    .filter((word) => word.length > 1);
}

function inferred(words: string[], hints: Record<string, string[]>) {
  return Object.entries(hints)
    .filter(([, list]) => words.some((word) => list.some((hint) => word === hint || (hint.length >= 5 && word.startsWith(hint)))))
    .map(([id]) => id);
}

type Role = "domain" | "visual-analogy" | "divergent";
interface Scored {
  app: InspirationApp;
  score: number;
  reasons: string[];
  domain: boolean;
  styleHits: string[];
  matchedScreen?: number;
}

export interface InspirationQuery {
  similarTo?: {appId:string; screen?:number; mode?:"design"|"purpose"|"balanced"};
  query?: string;
  categories?: string[];
  prefer?: string[];
  limit?: number;
  excludeAppIds?: string[];
}

export function searchInspiration(input: InspirationQuery) {
  const words = tokens(input.query ?? "");
  const categories = new Set([
    ...(input.categories ?? []),
    ...inferred(words, CATEGORY_HINTS),
  ]);
  const prefer = new Set([...(input.prefer ?? []), ...inferred(words, STYLE_HINTS)]);
  const excluded = new Set(input.excludeAppIds ?? []);
  const limit = Math.min(Math.max(input.limit ?? 3, 1), 12);

  const ref = input.similarTo;
  const ranker = inspirationRanker(input, appsById, INSPIRATION.version, categories.size > 0);
  if(ref) excluded.add(ref.appId);
  const refOrientation = ref ? appsById.get(ref.appId)?.orientation : undefined;
  const scored: Scored[] = INSPIRATION.apps
    .filter((app) => !excluded.has(app.id) && (!refOrientation || app.orientation === refOrientation))
    .map((app) => {
      const reasons: string[] = [];
      const match = ranker.rank(app, reasons);
      let score = match.score;
      const matchedScreen = match.matchedScreen;
      const domain = categories.has(app.category);
      if (domain) {
        score += input.categories?.includes(app.category) ? 6 : 4;
        reasons.push(`${INSPIRATION.categories[app.category]?.label ?? app.category} app`);
      }
      const styleHits = app.tags.filter((tag) => prefer.has(tag));
      if (styleHits.length) {
        score += styleHits.length * 3;
        reasons.push(`uses ${styleHits.join(" + ")}`);
      }
      const haystack = new Set(tokens(`${app.name} ${app.developer} ${app.note ?? ""}`));
      const textHits = words.filter((word) => word.length > 2 && !STOPWORDS.has(word) && !STYLE_WORDS.has(word) && haystack.has(word));
      if (textHits.length) {
        score += textHits.length * 1.5;
        reasons.push(`mentions ${[...new Set(textHits)].slice(0, 3).join(", ")}`);
      }
      if (!ref && app.note) {
        score += 1;
        reasons.push("has an editorial design note");
      }
      if (!ref && app.award) score += 0.5;
      if (!ref && app.chart) score += 0.5;
      return { app, score, reasons, domain, styleHits, matchedScreen };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.app.name.localeCompare(b.app.name));

  const picked: Array<Scored & { role: Role }> = [];
  const usedTemplates = new Set<string>();
  const take = (pool: Scored[], role: Role, count: number) => {
    for (const pass of [true, false]) {
      for (const item of pool) {
        if (picked.length >= limit || count <= 0) return;
        if (picked.some((p) => p.app.id === item.app.id)) continue;
        if (pass && usedTemplates.has(item.app.templateId)) continue;
        picked.push({ ...item, role });
        usedTemplates.add(item.app.templateId);
        count -= 1;
      }
    }
  };

  const domainPool = scored.filter((item) => item.domain);
  const analogyPool = scored.filter((item) => !item.domain && item.styleHits.length);
  if (ref || ranker.intents.length) {
    const domain = ref ? appsById.get(ref.appId)?.category : undefined;
    for (const item of scored.slice(0, limit)) {
      const analogy = domain ? item.app.category !== domain : categories.size > 0 && !item.domain;
      picked.push({ ...item, role: analogy ? "visual-analogy" : "domain" });
    }
  } else if (limit < 4) take(scored, "domain", limit);
  else {
    const domainCount = categories.size ? Math.ceil(limit / 2) : 0;
    const analogyCount = prefer.size ? Math.max(1, Math.floor(limit / 3)) : 0;
    take(domainPool, "domain", domainCount);
    take(analogyPool, "visual-analogy", analogyCount);
    const divergent = INSPIRATION.apps
      .filter(
        (app) =>
          app.note &&
          !excluded.has(app.id) &&
          !usedTemplates.has(app.templateId) &&
          !picked.some((p) => p.app.id === app.id),
      )
      .map((app) => ({
        app,
        score: app.tags.filter((t) => prefer.has(t)).length + (categories.has(app.category) ? 1 : 0),
        reasons: ["a different opening structure for contrast"],
        domain: categories.has(app.category),
        styleHits: [],
      }))
      .sort((a, b) => b.score - a.score || a.app.id.localeCompare(b.app.id));
    take(divergent, "divergent", 1);
    take(scored, "domain", limit - picked.length);
  }

  const relaxed: string[] = [];
  if (picked.length < limit && prefer.size) {
    relaxed.push("Style preferences matched few apps; filled with the closest category matches.");
    take(domainPool, "domain", limit - picked.length);
  }
  if (!picked.length) relaxed.push("No catalog app matched. Try broader words or a category id.");
  if (input.query?.trim() && !ref && !ranker.intents.length && !categories.size && !prefer.size)
    relaxed.push(
      "No purpose, category or style in the query was recognized, so these are general picks. Search again in English with the app type and the look, or use categories, prefer or similarTo.",
    );

  return {
    matchedIntents: ranker.intents,
    matchedCategories: [...categories],
    matchedStyles: [...prefer],
    relaxed,
    results: picked.map(({ app, role, reasons, matchedScreen }) => ({ app, role, matchedScreen, reason: reasons.join("; ") })),
    startingTemplates: rankTemplates(scored, picked, categories, prefer),
  };
}

export interface StartingTemplate {
  templateId: string;
  name: string;
  description: string;
  lesson: string;
  referenceApps: string[];
  why: string;
}

const TEMPLATE_COUNT = 3;
const REFERENCE_DEPTH = 15;

export function rankTemplates(
  scored: Scored[],
  picked: Scored[],
  categories: Set<string>,
  prefer: Set<string>,
): StartingTemplate[] {
  const pool = [...picked, ...scored.filter((item) => !picked.some((p) => p.app.id === item.app.id))].slice(0, REFERENCE_DEPTH);
  const top = Math.max(...pool.map((item) => item.score), 1);
  const fromSets = new Map<string, { score: number; apps: string[] }>();
  pool.forEach((item, rank) => {
    const entry = fromSets.get(item.app.templateId) ?? { score: 0, apps: [] };
    entry.score += (Math.max(item.score, 0) / top) / (1 + rank * 0.35);
    entry.apps.push(item.app.name);
    fromSets.set(item.app.templateId, entry);
  });
  const ranked = INSPIRATION.templates.map((template) => {
    const sets = fromSets.get(template.id);
    const categoryFit = template.categories.filter((c) => categories.has(c));
    const styleFit = template.styles.filter((s) => prefer.has(s));
    const score = (sets?.score ?? 0) + categoryFit.length * 0.45 + styleFit.length * 0.35;
    const why = [
      sets ? `closest template to ${sets.apps.slice(0, 3).join(", ")}` : "",
      categoryFit.length ? `made for ${categoryFit.map((c) => INSPIRATION.categories[c]?.label ?? c).join(" + ")}` : "",
      styleFit.length ? `uses ${styleFit.join(" + ")}` : "",
    ].filter(Boolean).join("; ");
    return { template, score, apps: sets?.apps ?? [], why };
  });
  ranked.sort((a, b) => b.score - a.score || a.template.id.localeCompare(b.template.id));
  const chosen = ranked.filter((r) => r.score > 0).slice(0, TEMPLATE_COUNT);
  for (const fallback of ["clean", "default", "bold"]) {
    if (chosen.length >= TEMPLATE_COUNT) break;
    const r = ranked.find((item) => item.template.id === fallback && !chosen.includes(item));
    if (r) chosen.push({ ...r, why: r.why || "a neutral template that adapts to any brand" });
  }
  return chosen.map(({ template, apps, why }) => ({
    templateId: template.id,
    name: template.name,
    description: template.description,
    lesson: template.lesson,
    referenceApps: apps.slice(0, 3),
    why,
  }));
}

export function imageUrl(path: string, size: "small" | "large", orientation: string) {
  const box =
    size === "large"
      ? orientation === "portrait" ? "460x996" : "996x460"
      : orientation === "portrait" ? "230x498" : "498x230";
  return `${IMAGE_HOST}${path}/${box}bb.jpg`;
}

function describeApp(app: InspirationApp) {
  const template = templatesById.get(app.templateId);
  return {
    appId: app.id,
    name: app.name,
    developer: app.developer,
    category: app.category,
    styles: app.tags,
    orientation: app.orientation,
    screenshotCount: app.screens.length,
    reviewedDeviceExamples: app.screens.flatMap((_, screen) => {
      const treatment = deviceExample(app.id + "/" + screen);
      return treatment ? [{ screen, treatment }] : [];
    }),
    closestTemplate: template
      ? { templateId: template.id, name: template.name, description: template.description, lesson: template.lesson }
      : { templateId: app.templateId },
    ...(app.note ? { designNote: app.note } : {}),
    ...(app.award ? { appleDesignAward: app.award } : {}),
    ...(app.chart ? { usTopChart: app.chart } : {}),
    libraryUrl: LIBRARY_URL + app.id,
    appStoreUrl: `https://apps.apple.com/${INSPIRATION.storefront}/app/id${app.id}`,
  };
}

type Content =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string };

const MAX_IMAGE_BYTES = 600_000;

async function fetchImage(url: string, signal?: AbortSignal) {
  if (!url.startsWith(IMAGE_HOST)) throw new Error("Image host not allowed");
  const response = await fetch(url, {
    signal: AbortSignal.any([AbortSignal.timeout(10_000), ...(signal ? [signal] : [])]),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const mimeType = response.headers.get("content-type")?.split(";")[0] ?? "";
  if (!/^image\/(jpeg|png|webp)$/.test(mimeType)) throw new Error("Not an image");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error("Image too large");
  return { data: bytes.toString("base64"), mimeType };
}

export async function contactSheet(
  entries: Array<{ label: string; app: InspirationApp; indexes: number[] }>,
  size: "small" | "large",
  includeImages: boolean,
  signal?: AbortSignal,
  asSets = false,
) {
  const missing: string[] = [];
  const content: Content[] = [];
  const unavailable = new Map<string, number[]>();
  for (const entry of entries) {
    content.push({ type: "text", text: entry.label });
    if (!includeImages || !entry.indexes.length) continue;
    const failed: number[] = [];
    unavailable.set(entry.app.id, failed);
    const images = await Promise.all(entry.indexes.map(async index => {
      try {
        return await fetchImage(imageUrl(entry.app.screens[index], size, entry.app.orientation), signal);
      } catch (error) {
        if (signal?.aborted) throw error;
        failed.push(index);
        missing.push(`${entry.app.name} #${index + 1}: ${(error as Error).message}`);
        return null;
      }
    }));
    if (asSets && images.some(Boolean)) {
      const strip = await renderSet(images.map(img => img ? Buffer.from(img.data, "base64") : null), entry.app.orientation === "landscape");
      content.push({ type: "image", mimeType: "image/jpeg", data: strip.toString("base64") });
    } else {
      images.forEach((img, i) => {
        if (!img) return;
        content.push({ type: "text", text: `${entry.app.name} · screenshot ${entry.indexes[i] + 1} of ${entry.app.screens.length}` });
        content.push({ type: "image", ...img });
      });
    }
  }
  return { content, missing, unavailable };
}

const DEFAULT_PREVIEW_BASE = "https://dashboard.applaunchflow.com";

async function templatePreviews(
  templates: StartingTemplate[],
  baseUrl: string,
  device: TemplatePreviewDeviceType,
  signal?: AbortSignal,
) {
  const content: Content[] = [];
  const missing: string[] = [];
  for (const [i, template] of templates.entries()) {
    content.push({
      type: "text",
      text: `Starting template ${i + 1}: ${template.name} (templateId ${template.templateId}) · ${template.description}. ${template.why ? template.why.charAt(0).toUpperCase() + template.why.slice(1) + ". " : ""}Lesson: ${template.lesson}`,
    });
    try {
      const response = await fetch(buildTemplatePreviewUrl(baseUrl, template.templateId, device), {
        signal: AbortSignal.any([AbortSignal.timeout(10_000), ...(signal ? [signal] : [])]),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > 4 * MAX_IMAGE_BYTES) throw new Error("Image too large");
      const jpeg = await sharp(bytes, { limitInputPixels: 4_000_000 })
        .resize({ width: 760, withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 84, mozjpeg: true })
        .toBuffer();
      content.push({ type: "image", mimeType: "image/jpeg", data: jpeg.toString("base64") });
    } catch (error) {
      if (signal?.aborted) throw error;
      missing.push(`template ${template.templateId}: ${(error as Error).message}`);
    }
  }
  return { content, missing };
}

const USAGE =
  "Inspiration is reference material only. Study structure, hierarchy, device treatment, rhythm and color strategy. Build with the project's own captures, approved assets and AppLaunchFlow editor elements. Never copy another app's screens, copy, awards, ratings, medical or performance claims, mascots or brand colors. Category, awards and charts do not prove conversion.";

const searchSchema = z.object({
  similarTo: z.strictObject({
    appId: z.string(),
    screen: z.number().int().nonnegative().optional(),
    mode: z.enum(["balanced", "design", "purpose"]).optional(),
  }).optional().describe("Omit screen to compare entire ordered sets by appId. Specify a zero-based screen to focus similarity on one example. Default balanced combines product fit with design. Use design for grayscale composition and style across categories, purpose for similar products regardless of layout (screen ignored for ranking)."),
  query: z
    .string()
    .max(300)
    .optional()
    .describe("In English, whatever language the user writes in: what the app does and the look you want, e.g. \"biological age and health tracking, premium, dark\". The search matches design and app purpose, not screenshot copy."),
  categories: z.array(z.enum(CATEGORY_IDS)).max(5).optional(),
  prefer: z
    .array(z.enum(STYLE_IDS))
    .max(5)
    .optional()
    .describe("Visual styles to favor: illustrated, dark-mode, minimalist, gradients, typography, cinematic, 3d, panoramic, handheld."),
  limit: z.number().int().min(1).max(12).optional().describe("Sets to return, default 3."),
  screensPerApp: z.number().int().min(1).max(10).optional().describe("Optional limit to the first N screens per set. Omit for the complete story in store order."),
  includeImages: z.boolean().optional().describe("Default true. Set false for metadata only."),
  excludeAppIds: z.array(z.string()).max(50).optional().describe("Apps already reviewed."),
  templateDevice: z.enum(["phone", "tablet", "desktop"]).optional().describe("Device for the starting template previews, default phone."),
});

const getSchema = z.object({
  appId: z.string().min(1).describe("appId from search_screenshot_inspiration."),
  screens: z
    .array(z.number().int().min(0).max(19))
    .max(10)
    .optional()
    .describe("Zero-based screenshot positions. Default: the whole sequence (up to 10)."),
  size: z.enum(["small", "large"]).optional().describe("small (230 px wide, default) or large (460 px wide)."),
  includeImages: z.boolean().optional(),
});

export function registerInspirationTools(server: McpServer, previewBaseUrl = DEFAULT_PREVIEW_BASE) {
  server.registerTool(
    "search_screenshot_inspiration",
    {
      title: "Search Screenshot Inspiration",
      description: `Searches AppLaunchFlow's curated library of ${INSPIRATION.apps.length} real App Store screenshot sets (${INSPIRATION.apps.reduce((n, a) => n + a.screens.length, 0)} screenshots, ${Object.keys(INSPIRATION.categories).length} categories, editorial design notes) and returns a labeled contact sheet: one image per app with its complete sequence in original store order, read left to right then top to bottom. matchedScreen is a zero-based pointer and never changes the order. Results include images plus category, styles, design note, the closest AppLaunchFlow template and why it matched, followed by three startingTemplates with dashboard previews: AppLaunchFlow templates to begin concepts from and then reshape freely. Write the query in English: common purpose and design terms map to offline image and text embeddings. reviewedDeviceExamples identifies specific zero-based screens with handheld, 3d perspective or tilted devices. Other style tags describe the whole app. Broad searches mix domain matches, visual analogies and a divergent idea. For a specific reference use similarTo. Use before designing new screenshots; open a full sequence with the inspiration detail tool. Read-only; needs no project.`,
      inputSchema: searchSchema,
    },
    async (args, context) => {
      try {
        if (!args.similarTo && !args.query && !args.categories?.length && !args.prefer?.length)
          throw new ToolInputError("INVALID_TOOL_INPUT", "Pass a query, categories or prefer.");
        const found = searchInspiration(args);
        const indexesFor = (app: InspirationApp) => app.screens.map((_,i)=>i).slice(0,args.screensPerApp);
        const sheet = await contactSheet(
          found.results.map(({ app, role, reason, matchedScreen }, i) => ({
            app,
            indexes: indexesFor(app),
            label: `${i + 1}. ${app.name} · 1–${indexesFor(app).length} of ${app.screens.length} in store order${matchedScreen===undefined?"":" · match #"+(matchedScreen+1)} (appId ${app.id}) · ${role} · ${app.category} · ${app.tags.join(", ")} · closest template ${app.templateId}. ${reason}.${app.note ? ` Note: ${app.note}` : ""}`,
          })),
          "small",
          args.includeImages ?? true,
          context?.mcpReq?.signal,
          true,
        );
        const previews = args.includeImages === false
          ? { content: [], missing: [] }
          : await templatePreviews(found.startingTemplates, previewBaseUrl, args.templateDevice ?? "phone", context?.mcpReq?.signal);
        const data = {
          catalogVersion: INSPIRATION.version,
          startingTemplates: found.startingTemplates,
          matchedIntents: found.matchedIntents,
          matchedCategories: found.matchedCategories,
          matchedStyles: found.matchedStyles,
          relaxed: found.relaxed,
          results: found.results.map(({ app, role, reason, matchedScreen }) => ({ ...describeApp(app), role, reason, matchedScreen,
            shownScreens: args.includeImages === false ? [] : indexesFor(app).filter(i=>!sheet.unavailable.get(app.id)?.includes(i)),
          })),
          missingImages: [...sheet.missing, ...previews.missing],
          usage: USAGE,
          next: "Read each set in order. Identify the opening promise, how later screens demonstrate it, and the closing benefit. Compare transitions and repetition across sets. Missing frames are marked X. Use get_screenshot_inspiration for individual images at larger size. Then begin each concept from a different dashboard template, usually these startingTemplates (any template from compose_screenshot_layout {} works too): compose_screenshot_layout with its templateId and the project's captures as ordered sources. The template is a reference, not a rule. Reshape it freely with what the sets taught you.",
        };
        return {
          content: [
            { type: "text" as const, text: `Inspiration contact sheet (catalog ${INSPIRATION.version}).\n\n${JSON.stringify(data, null, 2)}` },
            ...sheet.content,
            ...previews.content,
          ],
          structuredContent: { success: true, data },
        };
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "get_screenshot_inspiration",
    {
      title: "Get Screenshot Inspiration",
      description:
        "Returns one library app's screenshot sequence in store order as images, with its design note, category and style guidance and the closest AppLaunchFlow template and its lesson, plus similar apps. Use with an appId from inspiration search to study how a set builds from the opening screen. Read-only; needs no project.",
      inputSchema: getSchema,
    },
    async (args, context) => {
      try {
        const app = appsById.get(args.appId);
        if (!app)
          throw new ToolInputError(
            "INVALID_TOOL_INPUT",
            `Unknown inspiration appId "${args.appId}". Use an appId from search_screenshot_inspiration.`,
          );
        const requested = args.screens ?? app.screens.map((_, i) => i).slice(0, 10);
        const indexes = [...new Set(requested)].filter((i) => i < app.screens.length);
        if (!indexes.length)
          throw new ToolInputError("INVALID_TOOL_INPUT", `This app has ${app.screens.length} screenshots (0-${app.screens.length - 1}).`);
        const sheet = await contactSheet(
          [{ app, indexes, label: `${app.name} by ${app.developer}: screenshots in store order.` }],
          args.size ?? "small",
          args.includeImages ?? true,
          context?.mcpReq?.signal,
        );
        const similar = searchInspiration({ similarTo: { appId: app.id, screen: args.screens?.length === 1 ? indexes[0] : undefined }, limit: 4 })
          .results.map(({ app: other, matchedScreen, reason }) => ({
            appId: other.id, name: other.name, category: other.category, styles: other.tags, matchedScreen, reason,
          }));
        const data = {
          ...describeApp(app),
          shownScreens: indexes,
          categoryGuidance: INSPIRATION.categories[app.category]?.guidance,
          styleGuidance: Object.fromEntries(app.tags.map((tag) => [tag, INSPIRATION.styles[tag]?.guidance])),
          similar,
          missingImages: sheet.missing,
          usage: USAGE,
        };
        return {
          content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }, ...sheet.content],
          structuredContent: { success: true, data },
        };
      } catch (error) {
        return fail(error);
      }
    },
  );
}
