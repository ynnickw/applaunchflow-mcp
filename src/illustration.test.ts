import assert from "node:assert/strict";
import test from "node:test";
import { promises as dns } from "node:dns";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import sharp from "sharp";
import { createAppLaunchFlowServer } from "./index.js";
import { illustrationPath, illustrationPrompt } from "./tools/illustration.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const jobId = "00000000-0000-4000-8000-000000000009";
const storage = "https://ubvbpgodmmitzutgshzu.supabase.co/storage/v1/object";
const drawing = `${storage}/sign/screenshots/${projectId}/illustrations/ai-1-parrot.png?token=t`;
const mascot = `${storage}/sign/screenshots/${projectId}/illustrations/mascot.png?token=t`;

async function connect(t: test.TestContext, job: Record<string, unknown> = {}) {
  const png = await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  const requests: Array<{ path: string; body: any }> = [];
  t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  t.mock.method(globalThis, "fetch", async (input: URL | string, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    requests.push({ path: url.pathname, body });
    if (url.pathname.includes("/object/sign/")) return new Response(new Uint8Array(png), { headers: { "content-type": "image/png" } });
    if (url.pathname.endsWith("/illustrations/list"))
      return Response.json({ data: { illustrations: [{ path: "illustrations/mascot.png", signedUrl: mascot }] }, meta: {} });
    if (url.pathname.endsWith("/design-profile"))
      return Response.json({ data: { projectId, profile: { brand: { primary: "#1F3B2A", accent: "#EBCB72" }, artwork: { style: "soft clay 3D" } } }, meta: {} });
    if (url.pathname.endsWith("/illustrations/generate")) return Response.json({ data: { generationJobId: jobId }, meta: {} }, { status: 202 });
    if (url.pathname.endsWith("/generation-jobs"))
      return Response.json({ data: { job: { generation_id: projectId, operation: "/api/illustrations/generate", ...job } }, meta: {} });
    if (url.pathname.endsWith("/upload/signed-url")) {
      const path = `illustrations/${body.filename}`;
      return Response.json({ data: { path, filename: body.filename, uploadUrl: `${storage}/upload/sign/screenshots/${projectId}/${path}?token=once` }, meta: {} });
    }
    return Response.json({ data: {}, meta: {} });
  });
  const server = createAppLaunchFlowServer({ baseUrl: "https://dashboard.test", token: "fixture" }, { hosted: true });
  const client = new Client({ name: "illustration-test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  t.after(async () => {
    await client.close();
    await server.close();
  });
  return { requests, call: async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })) as any };
}

test("a drawing starts with the saved brand look and the referenced picture", async (t) => {
  const { call, requests } = await connect(t);
  const result = await call("generate_illustration", { projectId, prompt: "friendly parrot with a coffee cup", references: ["illustrations/mascot.png"] });
  assert.equal(result.structuredContent.data.generationJobId, jobId);
  const { body } = requests.find((request) => request.path.endsWith("/illustrations/generate"))!;
  assert.equal(body.count, 1);
  assert.equal(body.purpose, undefined);
  assert.deepEqual(body.screenshotUrls, [mascot]);
  assert.equal(body.prompt, "friendly parrot with a coffee cup\nStyle: soft clay 3D\nColors: #1F3B2A, #EBCB72");
  const missing = await call("generate_illustration", { projectId, prompt: "parrot", references: ["illustrations/unknown.png"] });
  assert.equal(missing.isError, true);
});

test("a finished drawing returns its layer path and a picture to look at", async (t) => {
  const { call } = await connect(t, { status: "completed", response_body: { urls: [drawing], generation: { width: 1024, height: 1024 } } });
  const result = await call("generate_illustration", { projectId, generationJobId: jobId });
  assert.deepEqual(JSON.parse(JSON.stringify(result.structuredContent.data.illustrations)), [
    { path: "illustrations/ai-1-parrot.png", size: [1024, 1024], previewShown: true },
  ]);
  assert.ok(result.content.some((block: any) => block.type === "image"));
  assert.ok(!JSON.stringify(result).includes("token=t"));
});

test("a used-up allowance points to the host's own image tool", async (t) => {
  const { call } = await connect(t, { status: "failed", error: "Monthly limit reached (1 illustrations)" });
  const { data } = (await call("generate_illustration", { projectId, generationJobId: jobId })).structuredContent;
  assert.equal(data.failed, true);
  assert.match(data.alternative, /image tool/);
});

test("a hosted agent uploads a local picture with a one-time command", async (t) => {
  const { call } = await connect(t);
  const result = await call("upload_asset", { projectId, fileType: "illustration", source: { filename: "parrot.png" } });
  const { data } = result.structuredContent;
  assert.match(data.path, /^illustrations\/[0-9a-f-]{36}-parrot\.png$/);
  assert.match(data.command, /^curl -fsS -X PUT -H "Content-Type: image\/png" --upload-file "LOCAL_FILE" "https:\/\/ubv/);
  for (const [fileType, filename] of [["font", "Brand.ttf"], ["illustration", "notes.txt"]])
    assert.equal((await call("upload_asset", { projectId, fileType, source: { filename } })).isError, true);
});

test("long prompts keep the subject and watermarked previews still resolve to the layer", () => {
  assert.equal(illustrationPrompt("x".repeat(500), { artwork: { style: "clay" } }).length, 500);
  assert.equal(
    illustrationPath(projectId, `${storage}/sign/screenshots/${projectId}/_asset-previews/a.png?token=t&alf_source=illustrations%2Fai-2.png`),
    "illustrations/ai-2.png",
  );
  assert.equal(illustrationPath(projectId, `${storage}/sign/screenshots/other/illustrations/ai-2.png`), undefined);
});
