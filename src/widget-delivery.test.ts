import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer, type Server } from "node:http";
import test from "node:test";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createHttpServer } from "./http.js";
import { externalWidget } from "./ui/widget-assets.js";

async function listen(server: Server) {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return `http://127.0.0.1:${address.port}`;
}

test("Claude widget pages use integrity-checked public files without changing other hosts", async (t) => {
  const dashboard = createServer((req, res) => {
    if (req.url === "/api/auth/mcp/introspect") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          active: true,
          clientId: "registered-client",
          userId: "fixture",
          scopes: [
            "projects:read",
            "projects:write",
            "assets:write",
            "generations:write",
          ],
        }),
      );
      return;
    }
    if (req.headers.authorization) return void res.writeHead(401).end();
    const path = req.url ?? "";
    if (path.endsWith(".html")) {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(
        `<link rel="stylesheet" href="/mcp-assets/shared-v1.css"><script src="${path.replace(".html", "-v1.js")}"></script>`,
      );
    } else if (path.endsWith(".css")) {
      res.writeHead(200, { "content-type": "text/css" });
      res.end("body{color:blue}");
    } else if (path.endsWith(".js")) {
      res.writeHead(200, { "content-type": "text/javascript" });
      res.end("export {};");
    } else res.writeHead(404).end();
  });
  const base = await listen(dashboard);
  const server = createHttpServer();
  const origin = await listen(server);
  const old = { ...process.env };
  process.env.APPLAUNCHFLOW_BASE_URL = base;
  process.env.APPLAUNCHFLOW_MCP_PUBLIC_URL = origin;
  t.after(() => {
    for (const key of [
      "APPLAUNCHFLOW_BASE_URL",
      "APPLAUNCHFLOW_MCP_PUBLIC_URL",
    ]) {
      if (old[key] === undefined) delete process.env[key];
      else process.env[key] = old[key];
    }
    server.close();
    dashboard.close();
  });
  async function connect(agent: string) {
    const client = new Client({ name: agent, version: "1" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(origin + "/mcp"), {
        requestInit: {
          headers: {
            authorization: "Bearer fixture-token",
            "user-agent": agent,
          },
        },
      }),
    );
    t.after(() => client.close());
    return client;
  }
  const claude = await connect("Claude/1");
  const other = await connect("ChatGPT/1");
  const widgets = (await claude.listResources()).resources.filter((r) =>
    r.uri.startsWith("ui://"),
  );
  assert.equal(widgets.length, 23);
  let total = 0;
  for (const { uri } of widgets) {
    const [page] = (await claude.readResource({ uri })).contents;
    assert.ok("text" in page);
    total += Buffer.byteLength(page.text);
    assert.doesNotMatch(page.text, /fixture-token|<style>/);
    const files = [
      ...page.text.matchAll(
        /(?:href|src)="([^"]+)" crossorigin="anonymous" integrity="sha384-([^"]+)"/g,
      ),
    ];
    assert.equal(files.length, 2, uri);
    const sources: string[] = [];
    for (const [, url, hash] of files) {
      const host = new URL(url).origin;
      assert.ok(host === base || host === origin);
      const ui = page._meta?.ui as { csp: { resourceDomains: string[] } };
      assert.ok(ui.csp.resourceDomains.includes(host));
      const res = await fetch(url);
      assert.equal(res.status, 200);
      if (host === origin) {
        assert.equal(res.headers.get("access-control-allow-origin"), "*");
        assert.match(res.headers.get("cache-control")!, /immutable/);
      }
      const content = await res.text();
      sources.push(content);
      assert.equal(createHash("sha384").update(content).digest("base64"), hash);
    }
    const [inline] = (await other.readResource({ uri })).contents;
    assert.ok("text" in inline);
    const [css, js] = sources;
    assert.ok(
      inline.text.includes(
        `<style>${css.replace(/<\/style/gi, "<\\/style")}</style>`,
      ),
      uri,
    );
    assert.ok(
      inline.text.includes(
        `<script type="module">${js.replace(/<\/script/gi, "<\\/script")}</script>`,
      ),
      uri,
    );
    assert.doesNotMatch(inline.text, /integrity="sha384-/);
  }
  assert.ok(total < 100_000);
  assert.equal(
    (await fetch(origin + "/widget-assets/" + "a".repeat(64) + ".js")).status,
    404,
  );
});

test("external widgets reject off-origin and unapproved asset paths", () => {
  for (const scriptPath of [
    "https://other.example/mcp-assets/app.js",
    "/api/account.js",
    "/mcp-assets/app.js?token=x",
  ]) {
    assert.throws(
      () =>
        externalWidget("https://example.org", "Example", "export {}", "", {
          scriptPath,
          stylePath: null,
        }),
      /Invalid widget URL/,
    );
  }
});
