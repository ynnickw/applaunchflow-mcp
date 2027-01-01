import assert from "node:assert/strict";
import test from "node:test";
import type { AddressInfo } from "node:net";
import { createRequire } from "node:module";
import { createServer as createNodeServer, request as nodeRequest } from "node:http";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createHttpServer, MAX_MCP_BODY_BYTES } from "./http.js";

async function withServer(
  callback: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = createHttpServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  try {
    await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

test("HTTP server exposes health and protected-resource metadata", async () => {
  await withServer(async (baseUrl) => {
    const health = await fetch(`${baseUrl}/healthz`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), {
      ok: true,
      service: "applaunchflow-mcp",
      version: (
        createRequire(import.meta.url)("../package.json") as { version: string }
      ).version,
      commitSha: null,
    });

    const metadata = await fetch(
      `${baseUrl}/.well-known/oauth-protected-resource`,
    );
    assert.equal(metadata.status, 200);
    const payload = (await metadata.json()) as {
      resource: string;
      authorization_servers: string[];
    };
    assert.equal(payload.resource, `${baseUrl}/mcp`);
    const compactMetadata = await fetch(`${baseUrl}/.well-known/oauth-protected-resource/mcp/compact`);
    assert.equal(compactMetadata.status, 404);
    assert.equal((await fetch(baseUrl + "/mcp/compact", { method: "POST" })).status, 404);
    assert.deepEqual(payload.authorization_servers, [
      "https://dashboard.applaunchflow.com",
    ]);
  });
});

async function rawRequestStatus(
  baseUrl: string,
  path: string,
  headers: Record<string, string> = {},
): Promise<number | undefined> {
  const { hostname, port } = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const request = nodeRequest(
      { hostname, port, path, headers, agent: false, timeout: 2_000 },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      },
    );
    request.once("timeout", () =>
      request.destroy(new Error(`No response for ${path}`)),
    );
    request.once("error", reject);
    request.end();
  });
}

test("unparseable request targets get a 400 and leave the server running", async () => {
  await withServer(async (baseUrl) => {
    for (const path of ["//", "///", "http://[/mcp"]) {
      assert.equal(await rawRequestStatus(baseUrl, path), 400, path);
    }
    assert.equal(await rawRequestStatus(baseUrl, "/mcp", { host: "[" }), 400);
    assert.equal(await rawRequestStatus(baseUrl, "/healthz"), 200);
  });
});

test("an unexpected request failure gets a 500 and leaves the server running", async () => {
  const previousUrl = process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL;
  try {
    await withServer(async (baseUrl) => {
      process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL = "not a url";
      assert.equal(await rawRequestStatus(baseUrl, "/healthz"), 500);
      delete process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL;
      assert.equal(await rawRequestStatus(baseUrl, "/healthz"), 200);
    });
  } finally {
    if (previousUrl === undefined) {
      delete process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL;
    } else {
      process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL = previousUrl;
    }
  }
});

test("health exposes only a validated Railway Git commit SHA", async () => {
  const previous = process.env.RAILWAY_GIT_COMMIT_SHA;
  try {
    process.env.RAILWAY_GIT_COMMIT_SHA = "A".repeat(40);
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/healthz`);
      assert.equal((await response.json()).commitSha, "a".repeat(40));
    });
    process.env.RAILWAY_GIT_COMMIT_SHA = "secret-or-arbitrary-value";
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/healthz`);
      assert.equal((await response.json()).commitSha, null);
    });
  } finally {
    if (previous === undefined) delete process.env.RAILWAY_GIT_COMMIT_SHA;
    else process.env.RAILWAY_GIT_COMMIT_SHA = previous;
  }
});

test("HTTP server exposes the configured OpenAI domain challenge", async () => {
  const previousToken = process.env.OPENAI_APPS_CHALLENGE_TOKEN;
  process.env.OPENAI_APPS_CHALLENGE_TOKEN = "openai-domain-challenge";

  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}/.well-known/openai-apps-challenge`,
      );
      assert.equal(response.status, 200);
      assert.equal(
        response.headers.get("content-type"),
        "text/plain; charset=utf-8",
      );
      assert.equal(await response.text(), "openai-domain-challenge");
    });
  } finally {
    if (previousToken === undefined) {
      delete process.env.OPENAI_APPS_CHALLENGE_TOKEN;
    } else {
      process.env.OPENAI_APPS_CHALLENGE_TOKEN = previousToken;
    }
  }
});

test("OpenAI domain challenge returns 404 when it is not configured", async () => {
  const previousToken = process.env.OPENAI_APPS_CHALLENGE_TOKEN;
  delete process.env.OPENAI_APPS_CHALLENGE_TOKEN;

  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}/.well-known/openai-apps-challenge`,
      );
      assert.equal(response.status, 404);
    });
  } finally {
    if (previousToken !== undefined) {
      process.env.OPENAI_APPS_CHALLENGE_TOKEN = previousToken;
    }
  }
});

test("MCP endpoint challenges unauthenticated callers with resource metadata", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "test", version: "1.0.0" },
        },
      }),
    });
    assert.equal(response.status, 401);
    assert.equal(
      response.headers.get("www-authenticate"),
      `Bearer resource_metadata="${baseUrl}/.well-known/oauth-protected-resource"`,
    );
  });
});

async function withIntrospectedServer(
  token: string,
  clientId: string,
  callback: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const introspectionServer = createNodeServer((request, response) => {
    if (
      request.url === "/api/auth/mcp/introspect" &&
      request.headers.authorization === `Bearer ${token}`
    ) {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          active: true,
          userId: "00000000-0000-4000-8000-000000000001",
          clientId,
          scopes: [
            "projects:read",
            "projects:write",
            "assets:write",
            "generations:write",
          ],
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
        }),
      );
      return;
    }
    response.writeHead(401).end();
  });
  await new Promise<void>((resolve) =>
    introspectionServer.listen(0, "127.0.0.1", resolve),
  );
  const { port } = introspectionServer.address() as AddressInfo;
  const previousDashboard = process.env.APPLAUNCHFLOW_BASE_URL;
  process.env.APPLAUNCHFLOW_BASE_URL = `http://127.0.0.1:${port}`;
  try {
    await withServer(callback);
  } finally {
    if (previousDashboard === undefined)
      delete process.env.APPLAUNCHFLOW_BASE_URL;
    else process.env.APPLAUNCHFLOW_BASE_URL = previousDashboard;
    await new Promise<void>((resolve, reject) =>
      introspectionServer.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

async function discoverTools(baseUrl: string, token: string, userAgent: string) {
  const client = new Client({ name: userAgent, version: "1" });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", baseUrl), {
      requestInit: { headers: { authorization: `Bearer ${token}`, "user-agent": userAgent } },
    }));
    return (await client.listTools()).tools;
  } finally {
    await client.close();
  }
}

test("builder discovery skips widget upload grants without leaking across clients", async () => {
  await withIntrospectedServer("shell-token", "registered-client", async (url) => {
    const normal = await discoverTools(url, "shell-token", "ChatGPT/1.0");
    const builder = await discoverTools(url, "shell-token", "Replit/1.0");
    assert.ok(normal.some(t => t.name === "prepare_asset_upload"));
    assert.deepEqual(builder, normal.filter(t => t.name !== "prepare_asset_upload"));
    assert.ok(builder.find(t => t.name === "upload_screenshots")?.inputSchema.properties?.directFiles);
    assert.deepEqual(await discoverTools(url, "shell-token", "ChatGPT/1.0"), normal);
  });
  await withIntrospectedServer("lovable-token", "https://api.lovable.dev/oauth/client-metadata", async (url) => {
    const tools = await discoverTools(url, "lovable-token", "node");
    assert.equal(tools.some(t => t.name === "prepare_asset_upload"), false);
    assert.ok(tools.some(t => t.name === "upload_screenshots"));
  });
});

test("Claude discovery preserves tool contracts and fits the directory budget", async () => {
  await withIntrospectedServer("directory-token", "registered-client", async baseUrl => {
    const list = (agent: string) => discoverTools(baseUrl, "directory-token", agent);
    const original = await list("OpenAI-Review-Test/1.0");
    const tools = await list("Claude/1.0");
    assert.equal(tools.length, 142);
    assert.deepEqual(await list("Anthropic/1.0"), tools);
    assert.deepEqual(await list("ChatGPT/1.0"), original);
    assert.deepEqual(await list("unknown"), original);
    const privateTools = [];
    for (const [i, tool] of tools.entries()) {
      const { _meta, ...definition } = tool;
      const { _meta: originalMeta, ...expected } = original[i];
      assert.deepEqual(definition, expected);
      assert.ok(originalMeta?.securitySchemes);
      assert.deepEqual(_meta?.ui, originalMeta.ui);
      if (originalMeta["openai/visibility"] === "private") {
        assert.deepEqual(_meta?.ui, { visibility: ["app"] });
        privateTools.push(tool.name);
      }
      const store = ["inspect_store", "prepare_store_change", "apply_store_change"].includes(tool.name);
      assert.deepEqual(_meta?.securitySchemes, store ? originalMeta.securitySchemes : undefined);
      assert.ok(!Object.keys(_meta ?? {}).some(key => key.startsWith("openai/")));
    }
    assert.deepEqual(privateTools.sort(), ["load_aso_view", "prepare_asset_upload", "store_review_snapshot"]);
    const escapedBytes = Buffer.byteLength(JSON.stringify(JSON.stringify(tools)));
    const listingReserve = 20_000;
    assert.ok(escapedBytes + listingReserve <= 250_000, `Escaped catalog uses ${escapedBytes} bytes`);
    assert.ok(tools.every(t => Buffer.byteLength(JSON.stringify(t)) < 100_000));
    await withIntrospectedServer("metadata-token", "https://claude.ai/oauth/client-metadata", async url => {
      assert.deepEqual(await discoverTools(url, "metadata-token", "node"), tools);
    });
  });
});

test("authenticated Streamable HTTP clients can initialize and discover tools", async () => {
  const previousPublicUrl = process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL;
  try {
    await withIntrospectedServer("test-access-token", "test-client", async (baseUrl) => {
      process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL = `${baseUrl}/mcp`;
      for (const method of ["GET", "DELETE"]) {
        const response = await fetch(`${baseUrl}/mcp`, {
          method,
          headers: { authorization: "Bearer test-access-token" },
        });
        assert.equal(response.status, 405);
        assert.equal(response.headers.get("allow"), "POST");
        assert.deepEqual(await response.json(), {
          jsonrpc: "2.0",
          error: { code: -32000, message: "Method not allowed" },
          id: null,
        });
      }

      const transport = new StreamableHTTPClientTransport(
        new URL(`${baseUrl}/mcp`),
        {
          requestInit: {
            headers: { authorization: "Bearer test-access-token" },
          },
        },
      );
      const oversized = await fetch(`${baseUrl}/mcp`, {
        method: "POST",
        headers: { authorization: "Bearer test-access-token", "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping", padding: "x".repeat(MAX_MCP_BODY_BYTES) }),
      });
      assert.equal(oversized.status, 413);
      assert.match(JSON.stringify(await oversized.json()), /HTTPS source URLs/);
      assert.equal((await fetch(`${baseUrl}/healthz`)).status, 200);
      const large = await fetch(`${baseUrl}/mcp`, {
        method: "POST",
        headers: {
          authorization: "Bearer test-access-token",
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping", params: { padding: "x".repeat(5 * 1024 * 1024) } }),
      });
      assert.equal(large.status, 200);
      await large.body?.cancel();
      const client = new Client({ name: "http-test", version: "1.0.0" });
      await client.connect(transport);
      try {
        const { tools } = await client.listTools();
        assert.equal(tools.length, 142);
        assert.ok(Buffer.byteLength(JSON.stringify(tools)) < 225_000, "Leave room for directory listing text within 250 KB");
        assert.ok(tools.some(t => t.name === "browse_projects"));
        assert.ok(tools.some(t => t.name === "list_assets"));
        assert.ok(!tools.some(t => t.name === "asset_catalog"));
        const legacy = new Client({ name: "legacy", version: "1" });
        await legacy.connect(new StreamableHTTPClientTransport(new URL(baseUrl + "/mcp?profile=compact"), {
          requestInit: { headers: { authorization: "Bearer test-access-token" } },
        }));
        try {
          assert.deepEqual((await legacy.listTools()).tools, tools);
        } finally {
          await legacy.close();
        }
        const preview = tools.find(tool => tool.name === "preview_layout")!;
        assert.deepEqual(preview.inputSchema.required, ["projectId"]);
        assert.ok(!("maxEdge" in preview.inputSchema.properties!));
        assert.ok("variantId" in preview.inputSchema.properties!);
      } finally {
        await client.close();
      }
    });
  } finally {
    if (previousPublicUrl === undefined)
      delete process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL;
    else process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL = previousPublicUrl;
  }
});

test("authenticated clients can pin the 2026-07-28 protocol", async () => {
  await withIntrospectedServer("modern-access-token", "modern-test-client", async (baseUrl) => {
    const observedProtocolVersions: Array<string | null> = [];
    const transport = new StreamableHTTPClientTransport(
      new URL(`${baseUrl}/mcp`),
      {
        requestInit: {
          headers: { authorization: "Bearer modern-access-token" },
        },
        fetch: async (input, init) => {
          const headers =
            input instanceof Request
              ? input.headers
              : new Headers(init?.headers);
          observedProtocolVersions.push(headers.get("mcp-protocol-version"));
          return fetch(input, init);
        },
      },
    );
    const client = new Client(
      { name: "modern-http-test", version: "1.0.0" },
      { versionNegotiation: { mode: { pin: "2026-07-28" } } },
    );
    await client.connect(transport);
    try {
      const catalog = await client.listTools();
      assert.equal(catalog.tools.length, 142);
      assert.equal(catalog.ttlMs, 0);
      assert.equal(catalog.cacheScope, "private");
      assert.ok(observedProtocolVersions.includes("2026-07-28"));
    } finally {
      await client.close();
    }
  });
});

test("a client with a cached catalog rediscovers the current tools and old preview names return server images", async () => {
  const projectId = "00000000-0000-4000-8000-000000000001";
  const variantId = "00000000-0000-4000-8000-000000000002";
  const requests: unknown[] = [];
  const dashboard = createNodeServer(async (req, res) => {
    res.setHeader("content-type", "application/json");
    if (req.url === "/api/auth/mcp/introspect") {
      res.end(JSON.stringify({ active: true, userId: projectId, clientId: "fixture",
        scopes: req.headers.authorization==="Bearer reader"?["projects:read"]:["projects:read", "projects:write", "assets:write", "generations:write"] }));
      return;
    }
    if (req.url === "/api/v1/screenshots/preview") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      requests.push(JSON.parse(raw));
      res.end(JSON.stringify({ projectId, variantId, draft: false, device: "phone", language: "en",
        platform: "android", size: "play-high", formatId: "android-play-high",
        status:"ready",previewId:"a".repeat(64),image:"/9j/2Q==", screens: [0] }));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>(resolve => dashboard.listen(0, "127.0.0.1", resolve));
  const old = process.env.APPLAUNCHFLOW_BASE_URL;
  process.env.APPLAUNCHFLOW_BASE_URL = `http://127.0.0.1:${(dashboard.address() as AddressInfo).port}`;
  try {
    await withServer(async (baseUrl) => {
      const reader = new Client({name:"reader",version:"1"});
      await reader.connect(new StreamableHTTPClientTransport(new URL(baseUrl+"/mcp"),{requestInit:{headers:{authorization:"Bearer reader"}}}));
      try{
        const listed=(await reader.listTools()).tools;
        assert.deepEqual(await discoverTools(baseUrl, "reader", "Claude/1.0"), listed);
        assert.ok(listed.some(t=>t.name==="preview_screenshot_set"));
        assert.ok(listed.some(t=>t.name==="get_screenshot_preview"));
        assert.ok(listed.some(t=>t.name==="get_layout"));
        assert.ok(listed.some(t=>t.name==="get_website"));
        assert.ok(!listed.some(t=>["list_website_signups","publish_website","update_website"].includes(t.name)));
        assert.ok(!listed.some(t=>["save_design","open_design","edit_design","render_screenshots","save_layout"].includes(t.name)));
        assert.ok(listed.every(t=>JSON.stringify(t._meta?.securitySchemes)===JSON.stringify([{type:"oauth2",scopes:["projects:read"]}])));
      }finally{await reader.close()}
      const events: string[] = [];
      const transport = new StreamableHTTPClientTransport(new URL(baseUrl + "/mcp"), {
        requestInit: { headers: { authorization: "Bearer cached-catalog-test" } },
      });
      const client = new Client({name: "cached", version: "1"}, {
        listChanged: { tools: { onChanged(error, tools) {
          if (error) events.push(error.message);
          else events.push(...(tools ?? []).map(t => t.name));
        } } },
      });
      try {
        await client.connect(transport);
        const result = await client.callTool({ name: "preview_screenshots", arguments: {
          projectId, variantId, platform: "android", screens: [0], maxEdge: 1400,
        } });
        assert.ok(!result.isError, JSON.stringify(result.content));
        assert.ok(result._meta?.previewGallery);
        assert.deepEqual(requests, [{projectId, variantId, platform: "android", screens: [0], clientPreview: true,serverPreview:true}]);
        for (let i = 0; i < 50 && !events.length; i++)
          await new Promise(resolve => setTimeout(resolve, 25));
        for (const name of ["compose_screenshot_layout", "review_promo_video", "plan_promo_motion", "preview_layout", "rename_variant"])
          assert.ok(events.includes(name), name);
        assert.ok(!events.includes("preview_screenshots"));
        const caps = await client.callTool({ name: "get_capabilities", arguments: {} });
        assert.ok(!caps.isError);
        assert.equal(events.length, 142);
        assert.equal((await client.callTool({ name: "preview_screenshots",
          arguments: { projectId, variantId, save: true } })).isError, true);
        assert.equal(requests.length, 1);

        let mismatch = false;
        const modern = new Client(
          { name: "pinned-catalog", version: "1" },
          { versionNegotiation: { mode: { pin: "2026-07-28" } } },
        );
        await modern.connect(new StreamableHTTPClientTransport(new URL(baseUrl + "/mcp"), {
          requestInit: { headers: { authorization: "Bearer cached-catalog-test" } },
          fetch: async (input, init) => {
            const request = new Request(input, init);
            if (mismatch && request.headers.get("mcp-name") === "preview_screenshots")
              request.headers.set("mcp-name", "preview_layout");
            return fetch(request);
          },
        }));
        try {
          const preview = () => modern.callTool({ name: "preview_screenshots", arguments: {
            projectId, variantId, platform: "ios", screens: [0], maxEdge: 1400,
          } });
          assert.ok((await preview())._meta?.previewGallery);
          assert.deepEqual(requests[1], {projectId, variantId, platform: "ios", screens: [0], clientPreview: true,serverPreview:true});
          mismatch = true;
          await assert.rejects(preview, /headers and body disagree/);
        } finally {
          await modern.close();
        }
        assert.equal(requests.length, 2);
      } finally {
        await client.close();
      }
    });
  } finally {
    if (old === undefined) delete process.env.APPLAUNCHFLOW_BASE_URL;
    else process.env.APPLAUNCHFLOW_BASE_URL = old;
    await new Promise<void>(resolve => dashboard.close(() => resolve()));
  }
});
