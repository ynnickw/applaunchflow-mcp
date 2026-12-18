import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";

test("store tools guide setup, scope external changes and retry the same approval", async (t) => {
  const projectId = crypto.randomUUID();
  const approvalId = crypto.randomUUID();
  const baseUrl = "https://dashboard.applaunchflow.com";
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: URL, init: RequestInit) => {
    const path = new URL(input).pathname;
    calls.push(path);
    const body = JSON.parse(String(init.body));
    const envelope = (data: unknown) =>
      Response.json({ data, meta: { requestId: crypto.randomUUID() } });
    if (path.endsWith("/inspect"))
      return envelope({ connected: false, appId: null });
    if (path.endsWith("/prepare"))
      return envelope({
        ...body,
        approvalId,
        token: "sealed",
        exportRequired: true,
      });
    assert.equal(path, "/api/v1/stores/publish-screenshots");
    assert.equal(new Headers(init.headers).get("idempotency-key"), approvalId);
    assert.deepEqual(body, { approvalId, token: "sealed", confirmed: true });
    return envelope({ state: "rendering" });
  });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = createAppLaunchFlowServer(
    { baseUrl, token: "fixture" },
    { hosted: true },
  );
  const client = new Client({ name: "store-test", version: "1" });
  await server.connect(b);
  await client.connect(a);
  t.after(async () => {
    await client.close();
    await server.close();
  });
  const { tools } = await client.listTools();
  const scopes = (name: string) =>
    (
      tools.find((t) => t.name === name)!._meta!.securitySchemes as {
        scopes: string[];
      }[]
    )[0].scopes;
  assert.ok(scopes("inspect_store").includes("stores:read"));
  assert.ok(!scopes("inspect_store").includes("stores:write"));
  assert.ok(scopes("apply_store_change").includes("stores:write"));
  assert.ok(!scopes("get_project").includes("stores:read"));
  const base = { projectId, provider: "google_play" };
  const call = (name: string, args: Record<string, unknown>) =>
    client.callTool({ name, arguments: args });
  for (const target of [
    { experimentId: crypto.randomUUID() },
    { customProductPageId: crypto.randomUUID() },
    { video: { exportId: crypto.randomUUID(), locale: "en-US" }, version: "1.0" },
  ]) {
    const change = {
      action: "publish",
      screenshots: crypto.randomUUID(),
      versionId: crypto.randomUUID(),
      version: "",
      locales: ["en"],
      sizes: ["ALF_IPHONE_DUO_INNER"],
      ...target,
    };
    const preview = await call("prepare_store_change", { projectId, provider: "apple", change });
    assert.deepEqual((preview.structuredContent as { data: { change: unknown } }).data.change, change);
  }
  calls.length = 0;
  const status = await call("inspect_store", base);
  assert.match(
    JSON.stringify(status.structuredContent),
    /Continue with Google/,
  );
  assert.match(JSON.stringify(status.structuredContent), /section=connections/);
  const manual = await call("inspect_store", { ...base, view: "pages" });
  assert.match(JSON.stringify(manual.structuredContent), /Play Console/);
  assert.equal(calls.length, 1);
  const preview = await call("prepare_store_change", {
    ...base,
    change: {
      action: "publish",
      screenshots: crypto.randomUUID(),
      locales: ["de"],
      sizes: ["phoneScreenshots"],
    },
  });
  assert.equal(preview.isError, undefined);
  const approval = { approvalId, token: "sealed", exportRequired: true };
  assert.equal((await call("apply_store_change", approval)).isError, true);
  assert.equal(calls.length, 2);
  for (let i = 0; i < 2; i++) {
    const result = await call("apply_store_change", {
      ...approval,
      confirmed: true,
    });
    assert.match(JSON.stringify(result.structuredContent), /rendering/);
  }
  assert.equal(calls.length, 4);
  for (const [provider, change] of [
    ["apple", { action: "submit-version", target: { versionId: "v1" } }],
    [
      "google_play",
      {
        action: "submit-version",
        target: { track: "production", versionCode: "23" },
        fraction: 0.1,
      },
    ],
    ["apple", { action: "stop-test", experimentId: "test1" }],
    [
      "google_play",
      {
        action: "create-version",
        versionString: "2.0",
        track: "beta",
        versionCode: "23",
      },
    ],
  ]) {
    const result = await call("prepare_store_change", {
      projectId,
      provider,
      change,
    });
    assert.equal(result.isError, undefined);
  }
  assert.equal(calls.length, 8);
  await call("prepare_store_change", {
    ...base,
    change: { action: "stop-test", experimentId: "test1" },
  });
  assert.equal(calls.length, 8);
});
