import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";
import type { Doc } from "./tools/design-operations.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const variantId = "00000000-0000-4000-8000-000000000002";
const target = { variantId, language: "en" };

function png(width: number, height: number) {
  const bytes = Buffer.alloc(33);
  Buffer.from("89504e470d0a1a0a0000000d49484452", "hex").copy(bytes);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

const layout: Doc = {
  template: "default",
  platform: "ios",
  canvasWidth: 1290,
  canvasHeight: 2796,
  backgroundColor: "#ffffff",
  themeColors: { primary: "#1F6F5C", background: "#ffffff", text: "#111111" },
  screens: [
    {
      id: "s0",
      index: 0,
      screenType: 0,
      texts: [
        {
          id: "t",
          type: "title",
          position: { x: 100, y: 100 },
          width: 1000,
          richContent: {
            type: "doc",
            attrs: { defaultFontSize: 120, defaultColor: "#FF00AA" },
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Run far" }] },
            ],
          },
        },
      ],
      screenshots: [],
      illustrations: [
        {
          id: "store",
          path: "/promovideo/AppStoreBadge.svg",
          position: { x: 645, y: 2500 },
          scale: 1,
        },
      ],
    },
  ],
};

async function connect() {
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://test.invalid", token: "fixture" },
    { hosted: true },
  );
  const client = new Client({ name: "review", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return {
    call: async (name: string, args: Doc) =>
      (await client.callTool({ name, arguments: args })) as Doc,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

test("drafts with store badges still render, and a review checks brand, captures and assets", async (t) => {
  const snapshots = new Map<string, Doc>();
  const previews: Doc[] = [];
  let profile: Doc | null = null;
  let previewsFail = false;
  t.mock.method(globalThis, "fetch", async (input: URL | string, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.hostname === "captures.test")
      return new Response(png(400, 800), { status: 206 });
    if (url.pathname.endsWith("/designs/revisions")) {
      const key = `${body.sessionId}/${body.revision}`;
      if (!body.snapshot) return Response.json({ snapshot: snapshots.get(key) });
      snapshots.set(key, body.snapshot);
      return Response.json({ saved: true });
    }
    if (url.pathname.endsWith("/design-profile"))
      return Response.json({ projectId, profile });
    if (url.pathname.endsWith("/screenshots/preview")) {
      if (previewsFail) return Response.json({ error: "down" }, { status: 503 });
      previews.push(body);
      if (JSON.stringify(body).includes("AppStoreBadge"))
        return Response.json({ error: "Invalid media path" }, { status: 422 });
      return Response.json({
        previewId: "a".repeat(64),
        status: "ready",
        image: "/9j/2Q==",
        screens: [0],
        warnings: ["A capture is missing on Android."],
        clientLayout: {
          screens: [
            {
              screenshots: [{ signedUrl: "https://captures.test/a.png" }, { signedUrl: "https://captures.test/b.png" }],
              illustrations: [{ signedUrl: "https://captures.test/logo.png", width: 700, scale: 1 }],
            },
          ],
        },
      });
    }
    return Response.json({
      language: "en",
      variant_id: variantId,
      mobile_layout: layout,
      updated_at: "now",
    });
  });
  const { call, close } = await connect();
  try {
    const opened = await call("open_design", { projectId, ...target });
    assert.equal(opened.isError, undefined, opened.content[0].text);
    const { sessionId } = opened.structuredContent.data;
    const edited = await call("edit_design", {
      projectId,
      sessionId,
      revision: 1,
      operations: [
        { action: "move_by", screen: 0, nodeId: "t", dx: 10, dy: 0 },
      ],
    });
    const { data } = edited.structuredContent;
    assert.deepEqual(data.preview.notShown, ["store"]);
    assert.ok(edited.content.some((block: Doc) => block.type === "image"));
    const stored = snapshots.get(`${sessionId}/2`)!;
    assert.equal(stored.doc.screens[0].illustrations.length, 1);

    const ref = { projectId, sessionId, revision: 2 };
    const review = (await call("review_design", ref)).structuredContent.data;
    const codes = review.findings.map((finding: Doc) => finding.code);
    assert.equal(codes.filter((code: string) => code === "low-resolution-capture").length, 1);
    assert.ok(codes.includes("low-resolution-artwork"), codes.join());
    assert.equal(review.palette.source, "design-theme");
    assert.match(JSON.stringify(review.findings), /missing on Android/);
    assert.ok(review.visualChecklist.length);

    profile = { brand: { primary: "#1F6F5C", background: "#ffffff" } };
    const branded = (await call("review_design", ref)).structuredContent.data;
    assert.equal(branded.palette.source, "design-profile");
    assert.match(JSON.stringify(branded.findings), /#ff00aa/i);

    previewsFail = true;
    const offline = await call("review_design", ref);
    assert.equal(offline.isError, undefined);
    assert.match(
      JSON.stringify(offline.structuredContent.data.findings),
      /could not be checked/,
    );
  } finally {
    await close();
  }
});
