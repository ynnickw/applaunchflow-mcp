import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";
import { clearListedToolsCache } from "./tool-metadata.js";

interface ToolEntry {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  _meta?: Record<string, unknown>;
}

const BENCHMARK_PROMPTS: ReadonlyArray<{
  query: string;
  accepted: readonly string[];
}> = [
  { query: "list my projects", accepted: ["list_projects", "browse_projects"] },
  { query: "check my API export quota and plan usage", accepted: ["get_plan_usage"] },
  { query: "list uploaded fonts in my project", accepted: ["list_media"] },
  { query: "list source screenshots for template generation", accepted: ["list_media"] },
  { query: "create a screenshot folder bound to German locale", accepted: ["manage_asset_folder"] },
  { query: "move uploaded screenshots into a folder", accepted: ["manage_asset_folder"] },
  { query: "edit the headline on screenshot screen 2", accepted: ["open_design", "edit_design"] },
  { query: "add a magnifier badge or change layout background color", accepted: ["edit_design"] },
  { query: "preview my screenshot set visually as an image", accepted: ["preview_design", "preview_screenshot_set"] },
  { query: "prepare personalized App Store screenshot styles picker", accepted: ["prepare_screenshot_styles", "browse_templates"] },
  { query: "browse 3D device models and calibrated handheld poses", accepted: ["editor_catalog"] },
  { query: "calculate headline font size fit to avoid clipping", accepted: ["measure_design"] },
  { query: "search App Store screenshot inspiration for fitness apps", accepted: ["screenshot_inspiration"] },
  { query: "draw a custom mascot illustration for my screenshots", accepted: ["generate_illustration"] },
  { query: "find real App Store ratings, customer reviews and press logos for social proof", accepted: ["find_social_proof"] },
  { query: "translate my screenshots into Japanese and German", accepted: ["translate_content"] },
  { query: "translate social graphics into Spanish", accepted: ["translate_content"] },
  { query: "duplicate an existing screenshot variant", accepted: ["manage_variant"] },
  { query: "rename a variant label", accepted: ["manage_variant"] },
  { query: "export and render screenshots for App Store Fastlane", accepted: ["render_screenshots"] },
  { query: "poll screenshot render job status and download url", accepted: ["inspect_jobs"] },
  { query: "generate three promo video concepts", accepted: ["generate_promo_video"] },
  { query: "create a 3D device demo video from recordings", accepted: ["create_device_video"] },
  { query: "inspect linked App Store Connect versions and reviews", accepted: ["inspect_store"] },
  { query: "reply to an App Store user review with approval", accepted: ["prepare_store_change", "apply_store_change"] },
  { query: "list tracked ASO keywords and rank history", accepted: ["inspect_keywords"] },
  { query: "add new keywords to track for US App Store", accepted: ["manage_keywords"] },
  { query: "update website privacy policy and custom markdown page", accepted: ["save_website"] },
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 1);
}

function rankBm25(tools: readonly ToolEntry[], query: string): string[] {
  const docs = tools.map((tool) => {
    const props = Object.keys(
      (tool.inputSchema?.properties as Record<string, unknown> | undefined) ??
        {},
    ).join(" ");
    const tokens = tokenize(
      `${tool.name} ${tool.name} ${tool.title ?? ""} ${tool.description ?? ""} ${props}`,
    );
    const freq = new Map<string, number>();
    for (const token of tokens) freq.set(token, (freq.get(token) ?? 0) + 1);
    return { name: tool.name, len: tokens.length || 1, freq };
  });
  const avgLen =
    docs.reduce((sum, doc) => sum + doc.len, 0) / Math.max(1, docs.length);
  const queryTerms = tokenize(query);
  const df = new Map<string, number>();
  for (const term of new Set(queryTerms)) {
    let count = 0;
    for (const doc of docs) if (doc.freq.has(term)) count += 1;
    df.set(term, count);
  }
  const k1 = 1.5;
  const b = 0.75;
  const N = docs.length;
  return docs
    .map((doc) => {
      let score = 0;
      for (const term of queryTerms) {
        const tf = doc.freq.get(term) ?? 0;
        if (tf === 0) continue;
        const n = df.get(term) ?? 0;
        const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
        score +=
          idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (doc.len / avgLen))));
      }
      return { name: doc.name, score };
    })
    .sort((a, bScore) => bScore.score - a.score)
    .map((item) => item.name);
}

test("canonical MCP catalog stays compact, unambiguous, and high-recall on BM25 search", async () => {
  clearListedToolsCache();
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://dashboard.applaunchflow.com", token: "bench-token" },
    { hosted: true },
  );
  const client = new Client({ name: "canonical-bench", version: "1" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  try {
    const listed = await client.listTools();
    const tools = listed.tools as ToolEntry[];
    const instructions = client.getInstructions() ?? "";
    const visible = tools.filter(
      (t) => t._meta?.["openai/visibility"] !== "private",
    );
    const modelFacing = visible.map(({ name, description, inputSchema }) => ({
      name,
      description,
      inputSchema,
    }));
    const estTokens = Math.round(
      (Buffer.byteLength(JSON.stringify(modelFacing), "utf8") +
        Buffer.byteLength(instructions, "utf8")) /
        4,
    );

    let top1 = 0;
    let top3 = 0;
    for (const prompt of BENCHMARK_PROMPTS) {
      const ranked = rankBm25(visible, prompt.query);
      if (prompt.accepted.includes(ranked[0])) top1 += 1;
      if (ranked.slice(0, 3).some((name) => prompt.accepted.includes(name)))
        top3 += 1;
    }

    assert.equal(tools.length, 72);
    assert.equal(visible.length, 68);
    assert.ok(estTokens < 30000, `Expected <30k tokens, got ${estTokens}`);
    assert.ok(top1 >= 22, `Expected BM25 Top-1 >= 22, got ${top1} of ${BENCHMARK_PROMPTS.length}`);
    assert.equal(top3, BENCHMARK_PROMPTS.length);
  } finally {
    await client.close();
    await server.close();
  }
});

test("canonical consolidated tools execute in 1 turn with strict validation and compacted store schemas", async (t) => {
  clearListedToolsCache();
  const projectId = "00000000-0000-4000-8000-000000000091";
  const variantId = "00000000-0000-4000-8000-000000000092";
  const renderId = "00000000-0000-4000-8000-000000000093";
  const folderId = "00000000-0000-4000-8000-000000000094";

  t.mock.method(globalThis, "fetch", async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const body =
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    if (url.pathname === "/api/assets/folders" && method === "POST") {
      return Response.json({ ok: true, folderId });
    }
    if (url.pathname.includes("/variants")) {
      if (method === "GET") {
        return Response.json({
          variants: [
            { id: variantId, label: "Old", is_active: true, has_content: true },
          ],
        });
      }
      return Response.json({ variant: { id: variantId, label: "New Label" } });
    }
    if (url.pathname.includes("/keywords")) {
      return Response.json({ trackedKeywords: [{ id: "k1", keyword: "focus" }], limit: 50 });
    }
    if (url.pathname === `/api/v1/renders/${renderId}`) {
      return Response.json({ data: { id: renderId, status: "rendering" }, meta: {} });
    }
    if (url.pathname === "/api/v1/stores/prepare") {
      return Response.json({
        data: { approvalId: projectId, token: "sealed", change: body?.change },
        meta: {},
      });
    }
    return Response.json({ ok: true });
  });

  const server = createAppLaunchFlowServer(
    { baseUrl: "https://dashboard.applaunchflow.com", token: "tok" },
    { hosted: true },
  );
  const client = new Client({ name: "canonical-e2e", version: "1" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  t.after(async () => {
    await client.close();
    await server.close();
  });

  const { tools } = await client.listTools();
  const fitRes = (await client.callTool({
    name: "measure_design",
    arguments: {
      kind: "fit_headline",
      text: "Focus Better",
      width: 320,
      height: 180,
      maxSize: 48,
      font: "Inter",
    },
  })) as { structuredContent: { success: boolean; data: { richContent: { attrs: { defaultFontSize: number } } } } };
  assert.equal(fitRes.structuredContent.success, true);
  assert.equal(fitRes.structuredContent.data.richContent.attrs.defaultFontSize, 48);

  const folderRes = await client.callTool({
    name: "manage_asset_folder",
    arguments: { action: "rename", projectId, folderId, name: "German iOS" },
  });
  assert.equal(folderRes.isError, undefined);

  const variantRes = await client.callTool({
    name: "manage_variant",
    arguments: {
      action: "rename",
      projectId,
      contentType: "screenshots",
      variantId,
      label: "New Label",
    },
  });
  assert.equal(variantRes.isError, undefined);

  const kwRes = await client.callTool({
    name: "inspect_keywords",
    arguments: { view: "tracked", projectId },
  });
  assert.equal(kwRes.isError, undefined);

  const jobRes = await client.callTool({
    name: "inspect_jobs",
    arguments: { kind: "render", renderId },
  });
  assert.equal(jobRes.isError, undefined);

  const storeDescribe = (await client.callTool({
    name: "prepare_store_change",
    arguments: {
      projectId,
      provider: "apple",
      change: { action: "place", describe: true },
    },
  })) as { structuredContent: { success: boolean; data: { action: string; inputSchema: { properties: Record<string, unknown> } } } };
  assert.equal(storeDescribe.structuredContent.success, true);
  assert.equal(storeDescribe.structuredContent.data.action, "place");
  assert.ok("placementType" in storeDescribe.structuredContent.data.inputSchema.properties);

  const storeBad = await client.callTool({
    name: "prepare_store_change",
    arguments: { projectId, provider: "apple", change: { action: "reply" } },
  });
  assert.equal(storeBad.isError, true);
  assert.match(JSON.stringify(storeBad.content), /Expected schema:.*replyText/);

  const storeGood = await client.callTool({
    name: "prepare_store_change",
    arguments: {
      projectId,
      provider: "apple",
      change: { action: "reply", reviewId: "rev-1", replyText: "Thanks!" },
    },
  });
  assert.equal(storeGood.isError, undefined);

  const storeTool = tools.find((tool) => tool.name === "prepare_store_change")!;
  assert.ok(JSON.stringify(storeTool.inputSchema).length < 2000);
});
