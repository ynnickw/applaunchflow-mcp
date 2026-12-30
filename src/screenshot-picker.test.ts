import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { connectTestClient } from "./test-client.js";
import { AppLaunchFlowClient } from "./client/api.js";
import {
  createScreenshotPickerResult,
  SCREENSHOT_PICKER_URI,
} from "./ui/screenshot-picker.js";

test("inline picker resource, private data, authenticated read, validation, and failures", async () => {
  const requests: string[] = [];
  let platform = "ios";
  let denied = false;
  let stale = false;
  let assetMissing = false;
  const api = createServer((req, res) => {
    requests.push(req.url || "");
    if (req.url === "/mcp-assets/screenshot-picker.html") {
      assert.equal(
        req.headers.authorization,
        undefined,
        "public widget must not receive OAuth tokens",
      );
      res.writeHead(assetMissing ? 404 : 200, { "content-type": "text/html" });
      res.end(
        '<!doctype html><html><head><link rel="stylesheet" href="/mcp-assets/picker-style-test.css"></head><body><script src="/mcp-assets/screenshot-picker-test.js"></script></body></html>',
      );
      return;
    }
    if (req.url === "/mcp-assets/picker-style-test.css") {
      assert.equal(req.headers.authorization, undefined);
      res.writeHead(200, { "content-type": "text/css" });
      res.end(
        '@font-face{font-family:Picker;src:url(./asset-font.woff2)} .icon{background:url("../mcp-assets/asset-icon.png")} .inline{background:url(data:image/png;base64,AA==)}',
      );
      return;
    }
    if (req.url === "/mcp-assets/screenshot-picker-test.js") {
      assert.equal(req.headers.authorization, undefined);
      res.writeHead(200, { "content-type": "application/javascript" });
      res.end(
        'const replacementTokens = "$& $` $\'"; document.getElementById("root").textContent = "picker";',
      );
      return;
    }
    assert.equal(req.headers.authorization, "Bearer test-token");
    res.setHeader("content-type", "application/json");
    if (req.url === "/api/v1/screenshots/generate") {
      res.end(
        JSON.stringify({
          catalogKey: "a".repeat(64),
          cacheHit: true,
          templatePayloads: { default: {} },
        }),
      );
      return;
    }
    if (req.url === "/api/v1/templates") {
      res.end(
        JSON.stringify({ templates: [{ id: "default", name: "Default" }] }),
      );
      return;
    }
    if (req.url === "/api/v1/screenshots/apply-template") {
      assert.equal(req.method, "POST");
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        assert.deepEqual(JSON.parse(body), {
          generationId: project,
          catalogKey: "a".repeat(64),
          templateId: "default",
          paletteMode: "v2",
        });
        res.end(
          JSON.stringify({
            variantId: "00000000-0000-4000-8000-000000000002",
            detectedLanguage: "en",
          }),
        );
      });
      return;
    }
    if (req.url === `/api/v1/projects/${project}/screenshot-illustrations`) {
      res.end(JSON.stringify({ enabled: false, pack: null }));
      return;
    }
    if (req.url?.startsWith("/api/v1/projects/")) {
      res
        .writeHead(denied ? 403 : 200)
        .end(
          JSON.stringify(
            denied
              ? { error: "Forbidden" }
              : { project: { id: project, platform } },
          ),
        );
      return;
    }
    if (req.url?.startsWith("/api/v1/screenshots/template-catalog?")) {
      res.writeHead(stale ? 400 : 200).end(
        JSON.stringify(
          stale
            ? { error: "Catalog expired" }
            : {
                templateIds: ["default"],
                paletteOptions: {},
                templateLayoutsByDevice: {
                  phone: {
                    default: {
                      screens: [],
                      privateAsset:
                        "https://example.invalid/signed-private-image",
                    },
                    __internal: {},
                  },
                },
              },
        ),
      );
      return;
    }
    res.writeHead(404).end("{}");
  });
  const project = "00000000-0000-4000-8000-000000000001";
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  const { client, close } = await connectTestClient({ baseUrl, token: "test-token" });
  const args = { generationId: project, catalogKey: "a".repeat(64) };
  const prepareArgs = {
    generationId: project,
    selectedScreenshotPaths: ["one.png", "two.png", "three.png"],
    deviceType: "phone",
  };
  const apiClient = new AppLaunchFlowClient({ baseUrl, token: "test-token" });
  try {
    const { tools } = await client.listTools();
    const prepareTool = tools.find(
      (item) => item.name === "prepare_screenshot_styles",
    )!;
    const browseTool = tools.find((item) => item.name === "browse_templates")!;
    assert.equal(prepareTool._meta?.ui, undefined);
    assert.equal(prepareTool._meta?.["openai/outputTemplate"], undefined);
    assert.equal(
      (browseTool._meta?.ui as any).resourceUri,
      SCREENSHOT_PICKER_URI,
    );
    assert.equal(
      browseTool._meta?.["openai/outputTemplate"],
      SCREENSHOT_PICKER_URI,
    );
    assert.equal(prepareTool.annotations?.readOnlyHint, false);
    assert.equal(browseTool.annotations?.readOnlyHint, true);
    const resource = await client.readResource({ uri: SCREENSHOT_PICKER_URI });
    assert.equal(resource.contents[0].mimeType, "text/html;profile=mcp-app");
    assert.ok("text" in resource.contents[0]);
    assert.match(
      resource.contents[0].text,
      new RegExp(`<base href="${baseUrl}/">`),
    );
    assert.match(resource.contents[0].text, /textContent = "picker"/);
    assert.match(
      resource.contents[0].text,
      new RegExp(
        `<meta name="applaunchflow-mcp-asset-origin" content="${baseUrl}">`,
      ),
    );
    assert.match(resource.contents[0].text, /\$& \$` \$'/);
    assert.match(
      resource.contents[0].text,
      new RegExp(`${baseUrl}/mcp-assets/asset-font\\.woff2`),
    );
    assert.match(
      resource.contents[0].text,
      new RegExp(`${baseUrl}/mcp-assets/asset-icon\\.png`),
    );
    assert.match(
      resource.contents[0].text,
      /url\(data:image\/png;base64,AA==\)/,
    );
    assert.doesNotMatch(resource.contents[0].text, /url\(["']?\.\.?\//);
    assert.doesNotMatch(resource.contents[0].text, /<script[^>]+src=/);
    assert.equal(
      resource.contents[0]._meta?.["openai/widgetDomain"],
      "https://mcp.applaunchflow.com",
    );
    assert.equal(
      (resource.contents[0]._meta?.ui as any).csp.frameDomains,
      undefined,
    );
    const result = await client.callTool({
      name: prepareTool.name,
      arguments: prepareArgs,
    });
    assert.equal(result.isError, undefined);
    assert.equal((result.structuredContent as any).success, true);
    assert.deepEqual((result.structuredContent as any).data.templateIds, [
      "default",
    ]);
    assert.equal(result._meta?.picker, undefined);
    assert.equal(
      (result.structuredContent as any).data.displayTool,
      "browse_templates",
    );
    assert.equal((result.structuredContent as any).data.artwork, "stock");
    assert.deepEqual(requests.slice(-2).sort(), [
      `/api/v1/projects/${project}/screenshot-illustrations`,
      "/api/v1/screenshots/generate",
    ]);
    const browsed = await client.callTool({
      name: browseTool.name,
      arguments: {
        ...args,
        deviceType: "phone",
        selectedTemplateId: "default",
      },
    });
    assert.equal(browsed.isError, undefined);
    assert.ok(
      JSON.parse(
        gunzipSync(
          Buffer.from(
            (browsed._meta?.picker as any).payloadGzipBase64,
            "base64",
          ),
        ).toString("utf8"),
      ).templateLayoutsByDevice.phone.default.privateAsset,
    );
    assert.equal(
      JSON.stringify(result.structuredContent).includes("signed-private-image"),
      false,
    );
    assert.equal(
      JSON.stringify(browsed.structuredContent).includes(
        "signed-private-image",
      ),
      false,
    );
    assert.match(
      (result.structuredContent as any).data.galleryUrl,
      /action=apply/,
    );
    assert.ok(requests.at(-2)?.startsWith("/api/v1/projects/"));
    assert.ok(
      requests.at(-1)?.startsWith("/api/v1/screenshots/template-catalog?"),
    );
    assert.equal(
      (result.structuredContent as any).message,
      "Reused personalized screenshot catalog",
    );
    assert.equal(
      requests.filter((path) => path === "/api/v1/screenshots/generate").length,
      1,
    );
    assert.equal(
      requests.includes("/api/v1/screenshots/apply-template"),
      false,
      "preparing the inline picker must not apply a selection",
    );
    assert.ok(
      JSON.stringify(result.content).includes(
        (result.structuredContent as any).data.galleryUrl,
      ),
      "the exact browser URL remains available without another tool call",
    );
    const reopened = await client.callTool({
      name: browseTool.name,
      arguments: args,
    });
    assert.equal(reopened.isError, undefined);
    assert.equal(
      requests.filter((path) => path === "/api/v1/screenshots/generate").length,
      1,
    );
    const discovery = await client.callTool({
      name: browseTool.name,
      arguments: {},
    });
    assert.equal((discovery._meta?.picker as any).mode, "discovery");
    const applied = await client.callTool({
      name: "apply_screenshot_style",
      arguments: { ...args, templateId: "default", paletteMode: "v2" },
    });
    assert.equal(applied.isError, undefined);
    assert.match(
      (applied.structuredContent as any).data.editorUrl,
      /variantId=00000000-0000-4000-8000-000000000002/,
    );
    assert.equal(
      requests.filter((path) => path === "/api/v1/screenshots/apply-template")
        .length,
      1,
    );
    for (const formatId of ["ios-duo-inner", "ios-duo-outer"]) {
      const duo = await client.callTool({
        name: "apply_screenshot_style",
        arguments: {
          ...args,
          templateId: "default",
          paletteMode: "v2",
          formatId,
        },
      });
      const url = new URL((duo.structuredContent as any).data.editorUrl);
      assert.equal(url.searchParams.get("device"), "phone");
      assert.equal(url.searchParams.get("format"), formatId);
      assert.equal(url.searchParams.get("language"), "en");
    }
    platform = "android";
    const android = await createScreenshotPickerResult(apiClient, {
      ...args,
      deviceType: "phone",
    });
    assert.equal(
      JSON.parse(
        gunzipSync(
          Buffer.from(android._meta.picker.payloadGzipBase64, "base64"),
        ).toString(),
      ).platform,
      "android",
    );
    for (const deviceType of ["phone", "tablet", "desktop"]) {
      const blocked = await client.callTool({
        name: "apply_screenshot_style",
        arguments: {
          ...args,
          deviceType,
          templateId: "default",
          formatId: "ios-duo-inner",
        },
      });
      assert.equal(blocked.isError, true);
    }
    assert.equal(
      requests.filter((path) => path === "/api/v1/screenshots/apply-template")
        .length,
      3,
    );
    denied = true;
    const before = requests.length;
    await assert.rejects(
      createScreenshotPickerResult(apiClient, { ...args, deviceType: "phone" }),
      /Forbidden/,
    );
    assert.equal(
      requests.length,
      before + 1,
      "unauthorized read must not fetch catalog",
    );
    const deniedBrowse = await client.callTool({
      name: browseTool.name,
      arguments: args,
    });
    assert.equal(deniedBrowse.isError, true);
    assert.equal(deniedBrowse._meta?.picker, undefined);
    denied = false;
    stale = true;
    await assert.rejects(
      createScreenshotPickerResult(apiClient, { ...args, deviceType: "phone" }),
      /Catalog expired/,
    );
    const staleBrowse = await client.callTool({
      name: browseTool.name,
      arguments: args,
    });
    assert.equal(staleBrowse.isError, true);
    assert.equal(staleBrowse._meta?.picker, undefined);
    const invalidBefore = requests.length;
    assert.equal(
      (
        await client.callTool({
          name: prepareTool.name,
          arguments: {
            ...prepareArgs,
            selectedScreenshotPaths: ["only-one.png"],
          },
        })
      ).isError,
      true,
    );
    assert.equal(requests.length, invalidBefore);
    assetMissing = true;
    await assert.rejects(
      client.readResource({ uri: SCREENSHOT_PICKER_URI }),
      /assets are unavailable/,
    );
  } finally {
    await close();
    await new Promise<void>((resolve) => api.close(() => resolve()));
  }
});
