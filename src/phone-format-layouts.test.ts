import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";

const project = "00000000-0000-4000-8000-000000000001";
const variant = "00000000-0000-4000-8000-000000000002";

test("independent phone format editing survives canonical Design Session validation and saves", async (t) => {
  const writes: Record<string, unknown>[] = [];
  const revisions = new Map<string, unknown>();
  const duoLayout = {
    template: "studio",
    platform: "ios",
    canvasWidth: 1290,
    canvasHeight: 2796,
    backgroundColor: "#111111",
    screens: [{ id: "slide-0", index: 0, screenType: 0, screenshots: [], texts: [] }],
  };
  t.mock.method(globalThis, "fetch", async (input: unknown, init?: RequestInit) => {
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
    if (!init?.method || init.method === "GET") {
      return Response.json({
        variant_id: variant,
        language: "en",
        updated_at: "2026-12-22T00:00:00.000Z",
        mobile_layout: duoLayout,
        tablet_layout: duoLayout,
        format_layouts: { "ios-duo-inner": duoLayout },
      });
    }
    writes.push(body);
    return Response.json({ success: true });
  });
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://dashboard.applaunchflow.com", token: "synthetic-local-test" },
    { hosted: true },
  );
  const client = new Client({ name: "phone-format-test", version: "1" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  await client.connect(ct);
  try {
    const bad = await client.callTool({
      name: "open_design",
      arguments: {
        projectId: project,
        variantId: variant,
        language: "en",
        device: "phone",
        format: "arbitrary-column",
      },
    });
    assert.equal(bad.isError, true);

    const opened: any = await client.callTool({
      name: "open_design",
      arguments: {
        projectId: project,
        variantId: variant,
        language: "en",
        device: "phone",
        format: "ios-duo-inner",
      },
    });
    assert.equal(opened.isError, undefined);
    const { sessionId, revision } = opened.structuredContent.data;
    const edited: any = await client.callTool({
      name: "edit_design",
      arguments: {
        projectId: project,
        sessionId,
        revision,
        preview: "none",
        operations: [
          {
            action: "update_screen",
            screens: [0],
            changes: { backgroundColor: "#ffffff" },
          },
        ],
      },
    });
    assert.equal(edited.isError, undefined);
    const saved: any = await client.callTool({
      name: "save_design",
      arguments: {
        projectId: project,
        sessionId,
        revision: edited.structuredContent.data.revision,
        target: opened.structuredContent.data.target,
      },
    });
    assert.equal(saved.isError, undefined);
    assert.match(saved.structuredContent.data.editorUrl, /format=ios-duo-inner/);
    assert.equal(
      (writes.at(-1)?.formatLayouts as Record<string, any>)?.["ios-duo-inner"]?.screens[0]?.backgroundColor,
      "#ffffff",
    );
  } finally {
    await client.close();
    await server.close();
  }
});
