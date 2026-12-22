import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";
import { SOCIAL_GRAPHICS_PICKER_URI } from "./ui/social-graphics-picker.js";
import { PROMO_VIDEO_PICKER_URI } from "./ui/promo-video-picker.js";

const project = "00000000-0000-4000-8000-000000000001";
const variant = "00000000-0000-4000-8000-000000000002";
const catalogKey = "a".repeat(64);
const candidateKey = "b".repeat(64);

test("social and promo pickers use standard MCP Apps metadata and server-owned apply data", async () => {
  const requests: Array<{ url: string; method: string; body?: unknown }> = [];
  const api = createServer((request, response) => {
    const url = request.url || "";
    requests.push({ url, method: request.method || "GET" });
    if (url.startsWith("/mcp-assets/")) {
      assert.equal(request.headers.authorization, undefined);
      if (url.endsWith("-test.js")) {
        response.writeHead(200, {
          "content-type": "application/javascript",
        });
        response.end('document.getElementById("root").textContent = "picker";');
        return;
      }
      const name = url.includes("social")
        ? "social-graphics-picker"
        : "promo-video-picker";
      response.writeHead(200, { "content-type": "text/html" });
      response.end(
        `<html><head></head><body><script src="/mcp-assets/${name}-test.js"></script></body></html>`,
      );
      return;
    }
    assert.equal(request.headers.authorization, "Bearer test-token");
    response.setHeader("content-type", "application/json");
    if (url === "/api/v1/graphics/generate") {
      response.end(
        JSON.stringify({
          catalogKey,
          cacheHit: true,
          templatePayloads: { "social-clean": {} },
        }),
      );
      return;
    }
    if (url === "/api/v1/social-templates") {
      response.end(
        JSON.stringify({ templates: [{ id: "social-clean", name: "Clean" }] }),
      );
      return;
    }
    if (url === "/api/v1/promovideo/generate") {
      response.end(
        JSON.stringify({
          candidateKey,
          candidates: [1, 2, 3].map((number) => ({
            id: `candidate-${number}`,
            title: `Concept ${number}`,
            config: { marker: `generated-${number}` },
          })),
        }),
      );
      return;
    }
    if (url.startsWith("/api/v1/projects/") && !url.endsWith("/screenshots")) {
      response.end(JSON.stringify({ id: project }));
      return;
    }
    if (url.startsWith("/api/v1/graphics/template-catalog?")) {
      response.end(
        JSON.stringify({
          templateIds: ["social-clean"],
          paletteOptions: {},
          templateLayoutsByFormat: {
            instagram_post: {
              "social-clean": {
                screens: [],
                privateAsset: "https://example.invalid/social-signed",
              },
            },
          },
        }),
      );
      return;
    }
    if (url.startsWith("/api/v1/promovideo/candidate-catalog?")) {
      response.end(
        JSON.stringify({
          generationId: project,
          candidateKey,
          screenshotPaths: ["mobile/one.png"],
          candidates: [1, 2, 3].map((number) => ({
            id: `candidate-${number}`,
            title: `Concept ${number}`,
            explanation: `Option ${number}`,
            durationInFrames: 450,
            config: {
              marker: `server-config-${number}`,
              logoUrl: "https://example.invalid/logo?token=test",
              tagline: null,
            },
          })),
        }),
      );
      return;
    }
    if (url === `/api/v1/projects/${project}/screenshots`) {
      response.end(
        JSON.stringify({
          paths: [`${project}/mobile/one.png`],
          screenshotUrls: ["https://example.invalid/screenshot-signed"],
          platforms: ["ios"],
          deviceTypes: ["phone"],
          defaultPlatform: "ios",
        }),
      );
      return;
    }
    if (
      url === "/api/v1/promovideo/apply-candidate" ||
      url === "/api/v1/graphics/apply-template"
    ) {
      let raw = "";
      request.on("data", (chunk) => {
        raw += chunk;
      });
      request.on("end", () => {
        const body = JSON.parse(raw) as Record<string, unknown>;
        requests.at(-1)!.body = body;
        response.end(JSON.stringify({ variantId: variant }));
      });
      return;
    }
    response.writeHead(404).end("{}");
  });

  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  const server = createAppLaunchFlowServer({ baseUrl, token: "test-token" });
  const client = new Client({ name: "picker-test", version: "1" });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);

  try {
    const { tools } = await client.listTools();
    for (const [toolName, uri] of [
      ["browse_social_templates", SOCIAL_GRAPHICS_PICKER_URI],
      ["browse_promo_concepts", PROMO_VIDEO_PICKER_URI],
    ] as const) {
      const tool = tools.find((item) => item.name === toolName)!;
      assert.equal(
        (tool._meta?.ui as { resourceUri?: string }).resourceUri,
        uri,
      );
      assert.equal(tool._meta?.["openai/outputTemplate"], uri);
      assert.equal(
        tool.annotations?.readOnlyHint,
        true,
      );
      const resource = await client.readResource({ uri });
      assert.equal(resource.contents[0].mimeType, "text/html;profile=mcp-app");
      assert.ok("text" in resource.contents[0]);
      assert.match(
        resource.contents[0].text,
        new RegExp(`<base href="${baseUrl}/">`),
      );
      assert.match(
        resource.contents[0].text,
        new RegExp(
          `<meta name="applaunchflow-mcp-asset-origin" content="${baseUrl}">`,
        ),
      );
      assert.match(resource.contents[0].text, /textContent = "picker"/);
      assert.doesNotMatch(resource.contents[0].text, /<script[^>]+src=/);
      assert.equal(
        resource.contents[0]._meta?.["openai/widgetDomain"],
        "https://mcp.applaunchflow.com",
      );
    }

    const social = await client.callTool({
      name: "prepare_social_graphics_styles",
      arguments: {
        generationId: project,
        selectedScreenshotPaths: ["one.png", "two.png", "three.png"],
        primaryFormat: "instagram_post",
      },
    });
    assert.equal((social.structuredContent as any).success, true);
    const prepareSocial = tools.find(
      (item) => item.name === "prepare_social_graphics_styles",
    )!;
    assert.equal(prepareSocial._meta?.ui, undefined);
    assert.equal(social._meta?.socialGraphicsPicker, undefined);
    assert.equal(
      (social.structuredContent as any).data.displayTool,
      "browse_social_templates",
    );
    assert.deepEqual((social.structuredContent as any).data.templateIds, [
      "social-clean",
    ]);
    assert.equal(
      JSON.stringify(social.structuredContent).includes("social-signed"),
      false,
    );
    assert.match(
      (social.structuredContent as any).data.galleryUrl,
      /action=apply/,
    );
    const browsedSocial = await client.callTool({
      name: "browse_social_templates",
      arguments: {
        generationId: project,
        catalogKey,
        format: "instagram_post",
        selectedTemplateId: "social-clean",
      },
    });
    assert.equal(browsedSocial.isError, undefined);
    assert.ok(
      JSON.parse(
        gunzipSync(
          Buffer.from(
            (browsedSocial._meta?.socialGraphicsPicker as any)
              .payloadGzipBase64,
            "base64",
          ),
        ).toString("utf8"),
      ).templateLayoutsByFormat.instagram_post["social-clean"].privateAsset,
    );
    assert.equal(
      JSON.stringify(browsedSocial.structuredContent).includes("social-signed"),
      false,
    );
    const reopenedSocial = await client.callTool({
      name: "browse_social_templates",
      arguments: {
        generationId: project,
        catalogKey,
        format: "instagram_post",
      },
    });
    assert.equal(reopenedSocial.isError, undefined);
    assert.equal(
      requests.filter((item) => item.url === "/api/v1/graphics/generate")
        .length,
      1,
    );
    const socialDiscovery = await client.callTool({
      name: "browse_social_templates",
      arguments: {},
    });
    assert.equal(
      (socialDiscovery._meta?.socialGraphicsPicker as any).mode,
      "discovery",
    );

    const preparation = await client.callTool({
      name: "generate_promo_video",
      arguments: {
        projectId: project,
        selectedScreenshotPaths: ["one.png", "two.png", "three.png"],
      },
    });
    assert.equal(preparation._meta?.promoVideoPicker, undefined);
    const promo = await client.callTool({name:"browse_promo_concepts", arguments:{projectId:project,candidateKey:(preparation.structuredContent as any).data.candidateKey}});
    assert.equal((promo.structuredContent as any).success, true);
    assert.equal(
      JSON.stringify(promo.structuredContent).includes("server-config"),
      false,
    );
    assert.deepEqual((promo._meta?.promoVideoPicker as any).screenshotUrls, [
      "https://example.invalid/screenshot-signed",
    ]);
    const privateBatch = JSON.parse(
      (promo._meta?.promoVideoPicker as any).batchJson,
    );
    assert.deepEqual(privateBatch.candidates[0].config, {
      marker: "server-config-1",
      logoUrl: "https://example.invalid/logo?token=test",
      tagline: null,
    });
    assert.equal("batch" in (promo._meta?.promoVideoPicker as any), false);

    assert.equal(privateBatch.candidates.length, 3);
    assert.equal(
      requests.filter((item) => item.url.endsWith("/generate")).length,
      2,
      "one preparation call per picker is sufficient",
    );
    assert.equal(
      requests.some((item) => item.url.includes("/apply-")),
      false,
      "preparing pickers must not apply a selection",
    );
    assert.ok(
      JSON.stringify(social.content).includes(
        (social.structuredContent as any).data.galleryUrl,
      ),
    );
    assert.ok(
      JSON.stringify(promo.content).includes(
        (promo.structuredContent as any).data.pickerUrl,
      ),
    );

    const appliedSocial = await client.callTool({
      name: "apply_social_graphics_style",
      arguments: {
        generationId: project,
        catalogKey,
        templateId: "social-clean",
        primaryFormat: "instagram_post",
        paletteMode: "v2",
      },
    });
    assert.equal((appliedSocial.structuredContent as any).success, true);
    assert.match(
      (appliedSocial.structuredContent as any).data.editorUrl,
      new RegExp(variant),
    );
    assert.deepEqual(
      requests.find((item) => item.url === "/api/v1/graphics/apply-template")
        ?.body,
      {
        generationId: project,
        catalogKey,
        templateId: "social-clean",
        primaryFormat: "instagram_post",
        paletteMode: "v2",
      },
    );

    const applied = await client.callTool({
      name: "apply_promo_video_candidate",
      arguments: {
        projectId: project,
        candidateKey,
        candidateId: "candidate-2",
      },
    });
    assert.equal((applied.structuredContent as any).success, true);
    assert.match(
      (applied.structuredContent as any).data.editorUrl,
      new RegExp(variant),
    );
    const applyRequest = requests.find(
      (item) => item.url === "/api/v1/promovideo/apply-candidate",
    )!;
    assert.deepEqual(applyRequest.body, {
      projectId: project,
      config: {
        marker: "server-config-2",
        logoUrl: "https://example.invalid/logo?token=test",
        tagline: null,
      },
      label: "Concept 2",
    });

    const invalid = await client.callTool({
      name: "apply_promo_video_candidate",
      arguments: { projectId: project, candidateKey, candidateId: "invented" },
    });
    assert.equal(invalid.isError, true);
    assert.equal(
      requests.filter(
        (item) => item.url === "/api/v1/promovideo/apply-candidate",
      ).length,
      1,
    );
  } finally {
    await client.close();
    await server.close();
    await new Promise<void>((resolve) => api.close(() => resolve()));
  }
});
