import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";

test("social graphics design sessions edit and save formats through the canonical workflow", async (t) => {
  const projectId = "00000000-0000-4000-8000-000000000001";
  const variantId = "00000000-0000-4000-8000-000000000002";
  const revisions = new Map<string, unknown>();
  const layout = {
    template: "social-clean",
    canvasWidth: 1200,
    canvasHeight: 630,
    backgroundColor: "#111111",
    screens: [
      {
        id: "saved",
        index: 0,
        screenType: 0,
        screenshots: [],
        texts: [],
      },
    ],
  };
  let saves = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      if (url.pathname === "/api/v1/designs/revisions") {
        const key = `${body.sessionId}:${body.revision}`;
        if ("snapshot" in body) {
          revisions.set(key, body.snapshot);
          return Response.json({ saved: true });
        }
        return Response.json({ snapshot: revisions.get(key) });
      }
      if (init?.method === "POST" && url.pathname === "/api/v1/graphics/format") {
        assert.equal(new Headers(init.headers).get("X-AppLaunchFlow-Frame-Policy"), "modern");
        saves++;
        return Response.json({ success: true, variantId });
      }
      if (url.pathname === "/api/v1/graphics") {
        return Response.json({
          variantId,
          language: "de",
          graphics: [{ format: "og", layout }],
        });
      }
      return Response.json({ ok: true });
    },
  );
  const server = createAppLaunchFlowServer({
    baseUrl: "https://dashboard.applaunchflow.com",
    token: "test",
  });
  const client = new Client({ name: "graphics-result-test", version: "1" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  await client.connect(ct);
  try {
    const opened: any = await client.callTool({
      name: "open_design",
      arguments: {
        projectId,
        kind: "graphics",
        variantId,
        language: "de",
        format: "og",
      },
    });
    assert.equal(opened.isError, undefined);
    const { sessionId, revision } = opened.structuredContent.data;
    const edited: any = await client.callTool({
      name: "edit_design",
      arguments: {
        projectId,
        sessionId,
        revision,
        preview: "none",
        operations: [
          {
            action: "update_screen",
            screens: [0],
            changes: { backgroundColor: "#222222" },
          },
        ],
      },
    });
    assert.equal(edited.isError, undefined);
    const saved: any = await client.callTool({
      name: "save_design",
      arguments: {
        projectId,
        sessionId,
        revision: edited.structuredContent.data.revision,
        target: opened.structuredContent.data.target,
      },
    });
    assert.equal(saved.isError, undefined);
    assert.match(saved.structuredContent.data.editorUrl, /format=og/);
    assert.equal(saves, 1);
  } finally {
    await client.close();
    await server.close();
  }
});
