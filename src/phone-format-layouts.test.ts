import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";

const project = "00000000-0000-4000-8000-000000000001";
test("format editing, reset and full-map saves survive real MCP schema validation and receipt checks", async (t) => {
  const writes: Record<string, unknown>[] = [];
  t.mock.method(globalThis, "fetch", async (_input: unknown, init?: RequestInit) => {
    if (!init?.method || init.method === "GET") return Response.json({mobile_layout: {screens: []}, format_layouts: {"ios-duo-inner": {screens: []}}});
    const body = JSON.parse(String(init.body));
    writes.push(body);
    return Response.json({success: true});
  });
  const server = createAppLaunchFlowServer({baseUrl: "https://dashboard.applaunchflow.com", token: "synthetic-local-test"}, {hosted: true});
  const client = new Client({name: "phone-format-test", version: "1"});
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  await client.connect(ct);
  try {
    const tools = (await client.listTools()).tools;
    assert.match(JSON.stringify(tools.find(x=>x.name === "transform_layout")?.inputSchema), /formatId/);
    const target = {generationId: project, language: "en"};
    const unread = await client.callTool({name: "transform_layout", arguments: {...target, formatId: "ios-duo-inner", resetFormat: true}});
    assert.equal(unread.isError, true);
    assert.equal(writes.length, 0);
    for (const input of [
      {formatId: "ios-duo-inner", operations: [{type: "update_node", target: {nodeType: "screen"}, changes: {backgroundColor: "#ffffff"}}]},
      {formatId: "ios-duo-inner", resetFormat: true},
    ]) {
      const read = await client.callTool({name: "get_layout", arguments: target});
      const data = (read.structuredContent as {data: {readReceipt?: string}}).data;
      const result = await client.callTool({name: "transform_layout", arguments: {...target, ...input, readReceipt: data.readReceipt}});
      assert.notEqual(result.isError, true);
      assert.equal(writes.at(-1)?.formatId, "ios-duo-inner");
      assert.match(JSON.stringify(result.structuredContent), /format=ios-duo-inner/);
    }
    const saved = await client.callTool({name: "save_layout", arguments: {...target, mobileLayout: {screens: []}, tabletLayout: {screens: []}, formatLayouts: {}}});
    assert.notEqual(saved.isError, true);
    assert.deepEqual(writes.at(-1)?.formatLayouts, {});
    const bad = await client.callTool({name: "transform_layout", arguments: {...target, formatId: "arbitrary-column", operations: []}});
    assert.equal(bad.isError, true);
  } finally {await client.close(); await server.close();}
});

test("focused widget previews preserve complete edit data and reject malformed selectors before writes", async (t) => {
  const full = { screens: Array.from({length: 10}, (_, i) => ({id: "slide-"+i, index:i})) };
  const writes: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => {
    if (init?.method === "POST") {
      assert.equal(new Headers(init.headers).get("X-AppLaunchFlow-Frame-Policy"), "modern");
      writes.push(String(init.body));
      return Response.json({success:true, updatedScreens:[8], layoutResult:{layouts:{tablet:full}}});
    }
    return Response.json({mobile_layout: full, tablet_layout: full});
  });
  const server = createAppLaunchFlowServer({baseUrl:"https://dashboard.applaunchflow.com",token:"test-token"});
  const client = new Client({name:"review", version:"1"});
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  await client.connect(ct);
  const target = {generationId:project, language:"en"};
  try {
    const compact = await client.callTool({
      name: "get_layout",
      arguments: {
        ...target,
        previewOnly: true,
        previewLayout: "tablet",
        previewScreens: [8, 7],
      },
    });
    const payload = JSON.parse(
      gunzipSync(
        Buffer.from(
          (compact._meta?.layoutResult as any).payloadGzipBase64,
          "base64",
        ),
      ).toString(),
    );
    assert.deepEqual(Object.keys(payload.layouts), ["tablet"]);
    assert.deepEqual(payload.previewScreens, [7, 8]);
    assert.deepEqual(
      Object.keys((compact.structuredContent as any).data).sort(),
      ["editorUrl", "previewTarget"],
    );
    assert.doesNotMatch(JSON.stringify(compact.content), /slide-8|readReceipt/);
    assert.equal(
      (
        await client.callTool({
          name: "get_layout",
          arguments: { generationId: project, previewOnly: true },
        })
      ).isError,
      true,
    );
    assert.equal(writes.length, 0);
    const read = await client.callTool({name:"get_layout", arguments:{...target,previewLayout:"tablet",previewScreens:[8,7]}});
    const preview = read._meta?.layoutResult as any;
    assert.deepEqual(Object.keys(preview.layouts), ["tablet"]);
    assert.deepEqual(preview.previewScreens, [7,8]);
    assert.equal(preview.layouts.tablet.screens.length, 10);
    assert.equal((read.structuredContent as any).data.layout.mobile_layout.screens.length,10);
    const edit = (selector: string) => client.callTool({name:"transform_layout",arguments:{...target, layouts:["tablet"],operations:[{type:"update_node",target:{nodeType:"screen",selector},changes:{backgroundColor:"#FFFFFF"}}]}});
    assert.equal((await edit("#slide-8")).isError,true);
    const op = {type:"delete_node",target:{nodeType:"text"},changes:{}};
    for (const input of [{operations:[{...op,screens:[8]}]}, {screens:[8],operations:[op]}]) {
      const invalid = await client.callTool({name:"transform_layout", arguments:{...target,...input}});
      assert.equal(invalid.isError,true);
    }
    assert.equal(writes.length,0);
    const updated = await edit("screenId:slide-8");
    assert.deepEqual((updated._meta?.layoutResult as any).previewScreens,[8]);
    assert.match((updated.structuredContent as any).data.editorUrl,/device=tablet/);
    assert.equal(writes.length,1);
    assert.equal((await client.callTool({name:"get_layout",arguments:{...target,previewScreens:[12]}})).isError,true);
  } finally {await client.close();await server.close();}
});
