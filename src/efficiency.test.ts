import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  Client,
  InMemoryTransport,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";
import { clearIntrospectionCache, createHttpServer } from "./http.js";
import { AppLaunchFlowClient, clearCatalogCache } from "./client/api.js";
import { clearListedToolsCache, compactJsonSchema } from "./tool-metadata.js";
import { clearPickerResourceCache } from "./ui/picker-resource.js";
import { SCREENSHOT_PICKER_URI } from "./ui/screenshot-picker.js";

test("tools/list strips Zod UUID regexes and $schema URIs while keeping strict runtime UUID validation", async () => {
  clearListedToolsCache();
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://dashboard.applaunchflow.com", token: "test-token" },
    { hosted: true },
  );
  const client = new Client({ name: "efficiency-schema-test", version: "1" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const { tools } = await client.listTools();
    const raw = JSON.stringify(tools);
    assert.equal(raw.includes('"$schema"'), false);
    assert.equal(raw.includes("00000000-0000-0000-0000-000000000000"), false);

    const getProject = tools.find((tool) => tool.name === "get_project")!;
    const prop = (
      getProject.inputSchema.properties as Record<
        string,
        Record<string, unknown>
      >
    ).projectId;
    assert.equal(prop.type, "string");
    assert.equal(prop.format, "uuid");
    assert.equal(prop.pattern, undefined);

    const badCall = await client.callTool({
      name: "get_project",
      arguments: { projectId: "not-a-uuid" },
    });
    assert.equal(badCall.isError, true);
    assert.match(
      JSON.stringify(badCall.content),
      /uuid/i,
    );

    const sample = compactJsonSchema({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      properties: {
        id: { type: "string", format: "uuid", pattern: "^[0-9a-f-]+$" },
        code: { type: "string", pattern: "^[a-z]{2}$" },
        count: { type: "integer", maximum: 9007199254740991 },
        meta: {
          type: "object",
          propertyNames: { type: "string" },
          additionalProperties: {},
        },
      },
    }) as Record<string, unknown>;
    assert.equal("$schema" in sample, false);
    const props = sample.properties as Record<string, Record<string, unknown>>;
    assert.equal(props.id.pattern, undefined);
    assert.equal(props.code.pattern, "^[a-z]{2}$");
    assert.equal(props.count.maximum, undefined);
    assert.equal(props.meta.propertyNames, undefined);
    assert.equal(props.meta.additionalProperties, undefined);

    const compose = tools.find((tool) => tool.name === "compose_screenshot_layout")!;
    const preview = tools.find((tool) => tool.name === "preview_screenshot_set")!;
    const draft = tools.find((tool) => tool.name === "screenshot_draft")!;
    assert.ok(JSON.stringify(compose.inputSchema).length > 5000);
    assert.ok(JSON.stringify(preview.inputSchema).length < 3000);
    assert.ok(JSON.stringify(draft.inputSchema).length < 2500);
  } finally {
    await client.close();
    await server.close();
  }
});

test("get_layout filters device layouts when devices is provided and get_release_render supports waitSeconds", async () => {
  let renderPolls = 0;
  let manifestCalls = 0;
  let downloadCalls = 0;
  const projectId = "00000000-0000-4000-8000-000000000021";
  const renderId = "00000000-0000-4000-8000-000000000022";
  const api = createServer((req, res) => {
    res.setHeader("content-type", "application/json");
    if (req.url?.startsWith("/api/v1/translations")) {
      res.end(
        JSON.stringify({
          data: {
            variant_id: "00000000-0000-4000-8000-000000000023",
            mobile_layout: { screens: [{ id: "m1" }] },
            tablet_layout: { screens: [{ id: "t1" }] },
            desktop_layout: { screens: [{ id: "d1" }] },
          },
          meta: {},
        }),
      );
      return;
    }
    if (req.url === `/api/v1/renders/${renderId}`) {
      renderPolls += 1;
      res.end(
        JSON.stringify({
          data: {
            id: renderId,
            status: renderPolls >= 2 ? "succeeded" : "rendering",
          },
          meta: {},
        }),
      );
      return;
    }
    if (req.url === `/api/v1/renders/${renderId}/manifest`) {
      manifestCalls += 1;
      res.end(JSON.stringify({ data: { files: ["a.png"] }, meta: {} }));
      return;
    }
    if (req.url === `/api/v1/renders/${renderId}/download`) {
      downloadCalls += 1;
      res.end(JSON.stringify({ data: { url: "https://dl.test/pkg.zip" }, meta: {} }));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  const port = (api.address() as AddressInfo).port;
  const server = createAppLaunchFlowServer({
    baseUrl: `http://127.0.0.1:${port}`,
    token: "tok",
  });
  const client = new Client({ name: "workflow-efficiency-test", version: "1" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  await client.connect(ct);
  try {
    const filtered = (await client.callTool({
      name: "get_layout",
      arguments: {
        generationId: projectId,
        language: "en",
        devices: ["mobile"],
      },
    })) as { structuredContent: { data: { layout: Record<string, unknown> } } };
    assert.ok(filtered.structuredContent.data.layout.mobile_layout);
    assert.equal(filtered.structuredContent.data.layout.tablet_layout, undefined);
    assert.equal(filtered.structuredContent.data.layout.desktop_layout, undefined);

    const rendered = (await client.callTool({
      name: "get_release_render",
      arguments: { renderId, waitSeconds: 5 },
    })) as {
      structuredContent: {
        data: { status: string; manifest?: unknown; download?: unknown };
      };
    };
    assert.equal(renderPolls, 2);
    assert.equal(rendered.structuredContent.data.status, "succeeded");
    assert.equal(manifestCalls, 1);
    assert.equal(downloadCalls, 1);
    assert.deepEqual(rendered.structuredContent.data.manifest, {
      files: ["a.png"],
    });
    assert.deepEqual(rendered.structuredContent.data.download, {
      url: "https://dl.test/pkg.zip",
    });
  } finally {
    await client.close();
    await server.close();
    await new Promise<void>((resolve) => api.close(() => resolve()));
  }
});

test("HTTP server caches active OAuth token introspection across sequential MCP calls", async () => {
  clearIntrospectionCache();
  let introspectCalls = 0;
  const authServer = createServer((req, res) => {
    if (req.url === "/api/auth/mcp/introspect") {
      introspectCalls += 1;
      if (req.headers.authorization === "Bearer cached-token-test") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            active: true,
            userId: "00000000-0000-4000-8000-000000000010",
            clientId: "cache-test",
            scopes: [
              "projects:read",
              "projects:write",
              "assets:write",
              "generations:write",
            ],
            expiresAt: Math.floor(Date.now() / 1000) + 300,
          }),
        );
        return;
      }
      res.writeHead(401).end();
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) =>
    authServer.listen(0, "127.0.0.1", resolve),
  );
  const authPort = (authServer.address() as AddressInfo).port;
  const prevBase = process.env.APPLAUNCHFLOW_BASE_URL;
  const prevPublic = process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL;
  process.env.APPLAUNCHFLOW_BASE_URL = `http://127.0.0.1:${authPort}`;
  delete process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL;

  const mcpServer = createHttpServer();
  await new Promise<void>((resolve) =>
    mcpServer.listen(0, "127.0.0.1", resolve),
  );
  const mcpPort = (mcpServer.address() as AddressInfo).port;

  try {
    const client = new Client({ name: "introspect-cache-test", version: "1" });
    await client.connect(
      new StreamableHTTPClientTransport(
        new URL(`http://127.0.0.1:${mcpPort}/mcp`),
        {
          requestInit: {
            headers: { authorization: "Bearer cached-token-test" },
          },
        },
      ),
    );
    try {
      await client.listTools();
      await client.ping();
      assert.equal(introspectCalls, 1);
    } finally {
      await client.close();
    }

    const rejected = await fetch(`http://127.0.0.1:${mcpPort}/mcp`, {
      method: "POST",
      headers: {
        authorization: "Bearer invalid-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    assert.equal(rejected.status, 401);
    assert.equal(introspectCalls, 2);
  } finally {
    mcpServer.closeAllConnections();
    authServer.closeAllConnections();
    await Promise.all([
      new Promise<void>((resolve) => mcpServer.close(() => resolve())),
      new Promise<void>((resolve) => authServer.close(() => resolve())),
    ]);
    if (prevBase === undefined) delete process.env.APPLAUNCHFLOW_BASE_URL;
    else process.env.APPLAUNCHFLOW_BASE_URL = prevBase;
    if (prevPublic === undefined) delete process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL;
    else process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL = prevPublic;
    clearIntrospectionCache();
  }
});

test("remote picker resources cache hashed JS/CSS assets and composed HTML across reads", async (t) => {
  clearPickerResourceCache();
  const origin = "https://cache-test.applaunchflow.com";
  let manifestFetches = 0;
  let jsFetches = 0;
  t.mock.method(globalThis, "fetch", async (input: string | URL) => {
    const url = new URL(String(input));
    if (url.pathname === "/mcp-assets/screenshot-picker.html") {
      manifestFetches += 1;
      return new Response(
        '<script src="/mcp-assets/screenshot-picker-HASH1.js"></script>',
        { headers: { "content-type": "text/html" } },
      );
    }
    if (url.pathname === "/mcp-assets/screenshot-picker-HASH1.js") {
      jsFetches += 1;
      return new Response("console.log('picker');", {
        headers: { "content-type": "application/javascript" },
      });
    }
    return new Response("not found", { status: 404 });
  });

  const server = createAppLaunchFlowServer({
    baseUrl: origin,
    token: "test-token",
  });
  const client = new Client({ name: "picker-cache-test", version: "1" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  await client.connect(ct);
  try {
    const first = await client.readResource({ uri: SCREENSHOT_PICKER_URI });
    const second = await client.readResource({ uri: SCREENSHOT_PICKER_URI });
    assert.equal(manifestFetches, 2);
    assert.equal(jsFetches, 1);
    assert.equal(
      (first.contents[0] as { text: string }).text,
      (second.contents[0] as { text: string }).text,
    );
  } finally {
    await client.close();
    await server.close();
    clearPickerResourceCache();
  }
});

test("AppLaunchFlowClient retries transient 503 once and caches public template catalogs", async () => {
  clearCatalogCache();
  let flakyAttempts = 0;
  let templateCalls = 0;
  const api = createServer((req, res) => {
    if (req.url === "/api/v1/flaky") {
      flakyAttempts += 1;
      if (flakyAttempts === 1) {
        res.writeHead(503, { "retry-after": "0" });
        res.end("temporary unavailable");
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (req.url === "/api/v1/templates") {
      templateCalls += 1;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ templates: [{ id: "clean-1" }] }));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  const port = (api.address() as AddressInfo).port;
  try {
    const client = new AppLaunchFlowClient({
      baseUrl: `http://127.0.0.1:${port}`,
      token: "tok",
    });
    const res = await client.requestJson<{ ok: boolean }>("/api/v1/flaky");
    assert.deepEqual(res, { ok: true });
    assert.equal(flakyAttempts, 2);

    const t1 = await client.listTemplates();
    const t2 = await client.listTemplates();
    assert.deepEqual(t1, { templates: [{ id: "clean-1" }] });
    assert.deepEqual(t2, t1);
    assert.equal(templateCalls, 1);
  } finally {
    await new Promise<void>((resolve) => api.close(() => resolve()));
    clearCatalogCache();
  }
});
