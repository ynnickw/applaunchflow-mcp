import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";
import { reviewLayout } from "./tools/design-review.js";
import { readMentions } from "./tools/public-mentions.js";
import { parseStoreApp, ratingCountLabel } from "./tools/social-proof.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const review = { title: "Replaced my scrolling", text: "I learn something every day.", rating: 5, reviewer: "Sam", date: "2026-11-02" };
const market = { country: "us", rating: 4.7, ratingCount: 4064, reviews: [review], reviewsAvailable: true };
const storeProof = {
  provider: "app_store",
  storeAppId: "123456789",
  name: "Demo",
  website: null,
  storeUrl: "https://apps.apple.com/us/app/id123456789",
  checkedAt: "2026-12-22T10:00:00.000Z",
  markets: [market, { ...market, country: "de", rating: 4.2, ratingCount: 12, reviews: [], reviewsAvailable: false }],
};

async function callProof(args: Record<string, unknown>, proof: unknown, metadata: Record<string, unknown> = {}) {
  const server = createAppLaunchFlowServer({ baseUrl: "https://invalid.local", token: "synthetic" }, { hosted: true });
  const requests: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : input);
    requests.push(url.pathname + url.search);
    const data = url.pathname.endsWith("/store/proof")
      ? { proof }
      : { project: { id: projectId, metadata }, variants: [] };
    return Response.json(url.pathname.startsWith("/api/v1/") ? { data, meta: { requestId: "id" } } : data);
  }) as typeof fetch;
  const client = new Client({ name: "proof-test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([server.connect(a), client.connect(b)]);
    const result = await client.callTool({ name: "find_social_proof", arguments: args });
    return { result, data: (result.structuredContent as Record<string, any>).data, requests };
  } finally {
    globalThis.fetch = realFetch;
    await client.close();
    await server.close();
  }
}

test("App Store proof keeps the review text and offers a rating element with count and country", async () => {
  const { result, data, requests } = await callProof({ app: "https://apps.apple.com/us/app/demo/id123456789", countries: ["us", "de"] }, storeProof);
  assert.ok(!result.isError);
  assert.ok(requests.some((path) => path.includes("/store/proof") && path.includes("id=123456789") && path.includes("countries=us")));
  assert.deepEqual(data.ratings[0].element, {
    nodeType: "rating",
    node: { presentation: "laurel-rating", rating: 4.7, label: "4K+ US ratings" },
  });
  assert.deepEqual(data.ratings.map((entry: { strong: boolean }) => entry.strong), [true, false]);
  assert.deepEqual(data.reviews, [{ ...review, country: "us" }]);
  assert.deepEqual(data.reviewsUnavailable, ["de"]);
  assert.match(data.rules.join(" "), /reviewer's permission/);
});

test("Google Play proof returns the numbers without a ready-made screenshot element", async () => {
  const { data } = await callProof(
    { app: "com.example.demo" },
    { ...storeProof, provider: "google_play", storeAppId: "com.example.demo", installs: 50000 },
  );
  assert.equal(data.ratings[0].element, undefined);
  assert.equal(data.installs, 50000);
  assert.match(data.rules.join(" "), /without ratings/);
});

test("an unlinked project asks for the store link and never looks up a rating", async () => {
  const { result, data, requests } = await callProof({ projectId }, storeProof);
  assert.ok(!result.isError);
  assert.equal(data.linked, false);
  assert.ok(!requests.some((path) => path.includes("/store/proof")));
});

test("store links and counts are read the way people write them", () => {
  assert.deepEqual(parseStoreApp("https://play.google.com/store/apps/details?id=com.example.demo"), { provider: "google_play", id: "com.example.demo" });
  assert.deepEqual(parseStoreApp("123456789"), { provider: "app_store", id: "123456789" });
  assert.equal(parseStoreApp("some app"), undefined);
  assert.deepEqual([131, 4064, 52_300_000].map(ratingCountLabel), ["131", "4K+", "52M+"]);
});

test("website mentions combine a press link with its logo and skip store badges, own pages and footers", () => {
  const { mentions, pressPage } = readMentions(
    `<h2>As seen in</h2>
     <a href="https://paper.example/story"><img src="/logos/daily.svg" alt="Daily Paper"></a>
     <a href="https://paper.example/story">Daily Paper on the app</a>
     <img src="/badges/app-store.svg" alt="Download on the App Store">
     <a href="/privacy">Privacy policy</a>
     <footer><a href="https://other.example/x">Other company</a><a href="/press">Press</a></footer>`,
    "https://demo.example/",
  );
  assert.deepEqual(mentions, [
    { title: "Daily Paper on the app", heading: "As seen in", logo: "https://demo.example/logos/daily.svg", link: "https://paper.example/story" },
  ]);
  assert.equal(pressPage, "https://demo.example/press");
});

test("the design review reports sample proof, store awards, unreadable quotes and Play claims", () => {
  const rating = (label: string, extra = {}) => ({
    id: label.slice(0, 6), nodeType: "rating", presentation: "review-card", rating: 5, label, labelColor: "#111111",
    position: { x: 600, y: 900 }, size: 300, ...extra,
  });
  const layout = (platform: string, ratings: unknown[]) => ({
    platform, canvasWidth: 1290, canvasHeight: 2796, backgroundColor: "#FFFFFF",
    screens: [{ id: "s0", index: 0, texts: [], screenshots: [], illustrations: [], ratings }],
  });
  const codes = (value: unknown) =>
    reviewLayout(value as never, { brand: ["#111111"], status: [] }).findings.map((finding) => finding.code);
  const sample = codes(layout("ios", [rating("My new favorite app\nReviewer name"), rating("EDITORS’ CHOICE\nApp Store")]));
  assert.ok(sample.includes("placeholder-proof") && sample.includes("store-recognition"));
  assert.ok(codes(layout("ios", [rating("Replaced my scrolling\nSam", { cardColor: "#1F3B2A" })])).includes("low-contrast-proof"));
  const real = codes(layout("ios", [rating("Replaced my scrolling\nSam", { cardColor: "#FBFAF5" })]));
  assert.ok(!real.some((code) => /proof|recognition|play-store/.test(code)));
  assert.ok(codes(layout("android", [rating("Replaced my scrolling\nSam")])).includes("play-store-claims"));
});
