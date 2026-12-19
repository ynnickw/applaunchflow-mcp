import examples from "../resources/device-examples.json" with { type: "json" };
import generated from "../resources/visual-index.json" with { type: "json" };
import { ToolInputError } from "../telemetry.js";
import type { InspirationQuery } from "./inspiration.js";

export function deviceExample(key: string) {
  return (examples as Record<string, { label: string }>)[key]?.label;
}

type Vectors = Record<string, string>;
type Intents = Record<
  string,
  { terms: string[]; scores: Record<string, number> }
>;
interface Entry {
  id: string;
  category: string;
  tags: string[];
  screens: string[];
}
const index = generated as unknown as {
  version: string;
  images: Vectors;
  layouts: Vectors;
  titles: Vectors;
  products: Vectors;
  purpose: Intents;
  design: Intents;
};

function decode(vectors: Vectors) {
  const decoded = new Map<string, Float32Array>();
  return (key: string) => {
    const existing = decoded.get(key);
    if (existing) return existing;
    const bytes = Buffer.from(vectors[key], "base64");
    const signed = new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length);
    const norm = Math.sqrt(signed.reduce((sum, x) => sum + x * x, 0)) || 1;
    const result = Float32Array.from(signed, (x) => x / norm);
    decoded.set(key, result);
    return result;
  };
}
const image = decode(index.images),
  layout = decode(index.layouts),
  title = decode(index.titles),
  product = decode(index.products);

function dot(a: Float32Array, b: Float32Array) {
  let score = 0;
  for (let i = 0; i < a.length; i++) score += a[i] * b[i];
  return score;
}

function matching(intents: Intents, words: string) {
  return Object.entries(intents).filter(([, intent]) =>
    intent.terms.some((term) => words.includes(" " + term + " ")),
  );
}
type Matches = ReturnType<typeof matching>;
function affinity(matches: Matches, id: string) {
  return (
    matches.reduce(
      (sum, [, intent]) => sum + Math.max(-2, Math.min(4, intent.scores[id])),
      0,
    ) / Math.max(1, matches.length)
  );
}

function similarity(a: string, b: string) {
  return 0.8 * dot(image(a), image(b)) + 0.2 * dot(layout(a), layout(b));
}

export function orderedSimilarity(a: Entry, b: Entry) {
  const count = Math.max(a.screens.length, b.screens.length);
  let total = 0;
  for (let i = 0; i < count; i++) {
    const progress = i / Math.max(1, count - 1);
    const at = (app: Entry) =>
      app.id + "/" + Math.round(progress * (app.screens.length - 1));
    total += similarity(at(a), at(b));
  }
  return total / count;
}

export function inspirationRanker(
  input: InspirationQuery,
  apps: Map<string, Entry>,
  version: string,
  hasDomain: boolean,
) {
  const ref = input.similarTo;
  const seed = ref && apps.get(ref.appId);
  const key = ref?.appId + "/" + (ref?.screen ?? 0);
  if (index.version !== version)
    throw Error("Rebuild the inspiration index for this catalog.");
  if (ref && (!seed || !index.images[key]))
    throw new ToolInputError(
      "INVALID_TOOL_INPUT",
      "No indexed image at that position.",
    );
  const mode = ref?.mode ?? "balanced";
  const words =
    " " +
    (input.query ?? "")
      .toLowerCase()
      .split(/[^\p{L}\d+-]+/u)
      .join(" ") +
    " ";
  const purposes = matching(index.purpose, words);
  const styleWords = words + (input.prefer ?? []).join(" ") + " ";
  const designs = matching(index.design, styleWords);
  const requested = new Set<string>();
  if (/ (handheld|hand|holding|hands) /.test(styleWords))
    requested.add("handheld");
  if (/ (3d|perspective|perspektive|angled|depth) /.test(styleWords))
    requested.add("3d");
  if (/ (tilted|gedreht|geneigt|schräg) /.test(styleWords))
    requested.add("tilted");
  const deviceBoost = (label?: string) => {
    if (!label) return 0;
    if (requested.has(label))
      return purposes.length || hasDomain || ref ? 5 : 16;
    if (requested.size && label === "tilted" && requested.has("3d")) return 2;
    if (
      !requested.size &&
      visual &&
      ref?.screen !== undefined &&
      label === deviceExample(key)
    )
      return mode === "design" ? 9 : 4;
    return 0;
  };
  const visual = seed && mode !== "purpose";
  const functional = seed && mode !== "design";
  const sequence = visual && ref?.screen === undefined;
  return {
    intents: [...purposes, ...designs]
      .map(([name]) => name)
      .concat([...requested]),
    rank(app: Entry, reasons: string[]) {
      let score = 0;
      let matchedScreen: number | undefined;
      if (functional && seed) {
        const same = seed.category === app.category;
        const relevance =
          0.6 * dot(product(seed.id), product(app.id)) +
          0.4 * dot(title(seed.id), title(app.id));
        score +=
          mode === "purpose"
            ? 45 * relevance + (same ? 7 : 0)
            : 14 * relevance + (same ? 2 : 0);
        reasons.push(
          same ? "same app category" : "compared app purpose across categories",
        );
      }
      if (visual || designs.length || requested.size) {
        let best = -Infinity;
        for (let i = 0; i < app.screens.length; i++) {
          const candidate = app.id + "/" + i;
          const value =
            (visual && !sequence ? 32 * similarity(key, candidate) : 0) +
            1.5 * affinity(designs, candidate) +
            deviceBoost(deviceExample(candidate));
          if (value > best) {
            best = value;
            matchedScreen = i;
          }
        }
        score += best;
        if (sequence && seed) {
          score += 32 * orderedSimilarity(seed, app);
          if (!designs.length && !requested.size) matchedScreen = undefined;
        }
        const example = deviceExample(app.id + "/" + matchedScreen);
        if (example) reasons.push("reviewed device example: " + example);
        if (visual && seed) {
          const shared = app.tags.filter(
            (t) =>
              t !== "dark-mode" && t !== "gradients" && seed.tags.includes(t),
          );
          score += Math.min(2, shared.length) * 2;
          if (shared.length) reasons.push("shared style: " + shared.join(", "));
          reasons.push(
            sequence
              ? "grayscale composition across the ordered set"
              : "grayscale image and layout match on screen " + matchedScreen,
          );
        }
        const cues = designs.filter(
          ([, intent]) => intent.scores[app.id + "/" + matchedScreen] > 0.5,
        );
        if (cues.length && !requested.size)
          reasons.push(
            "estimated visual cues: " + cues.map(([p]) => p).join(", "),
          );
      }
      if (purposes.length) {
        const relevance = affinity(purposes, app.id);
        score += 4 * relevance;
        const cues = purposes.filter(
          ([, intent]) => intent.scores[app.id] > 0.5,
        );
        if (cues.length)
          reasons.push(
            "estimated app purpose: " + cues.map(([p]) => p).join(", "),
          );
      }
      return { score, matchedScreen };
    },
  };
}
