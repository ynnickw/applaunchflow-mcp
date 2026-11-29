import assert from "node:assert/strict";
import test from "node:test";
import type { McpServer } from "@modelcontextprotocol/server";
import type { AppLaunchFlowClient } from "./client/api.js";
import { mergeWebsitePages, registerWebsiteTools } from "./tools/website.js";

const document = {
  hero: { headline: "Keep me" },
  links: { websiteUrl: "https://example.com", contactEmail: "old@example.com" },
  legal: { privacy: "old privacy", terms: "old terms", support: "old support" },
  seo: { title: "Old title", description: "Old description" },
};

test("website pages merge only the supplied fields", () => {
  const merged = mergeWebsitePages(document, {
    privacyPolicy: "# Privacy",
    links: { contactEmail: "new@example.com" },
    seo: { title: "New title" },
  });
  assert.deepEqual(merged, {
    hero: { headline: "Keep me" },
    links: { websiteUrl: "https://example.com", contactEmail: "new@example.com" },
    legal: { privacy: "# Privacy", terms: "old terms", support: "old support" },
    seo: { title: "New title", description: "Old description" },
  });
});

test("empty strings clear a page or link on purpose", () => {
  const merged = mergeWebsitePages(document, {
    support: "",
    links: { websiteUrl: "" },
  });
  assert.equal(merged.legal.support, "");
  assert.equal(merged.links.websiteUrl, "");
});

test("saving a custom page forwards its exact draft revision with a page-only payload", async () => {
  type Handler = (value: unknown) => Promise<unknown>;
  let invoke: Handler | undefined;
  const requests: unknown[] = [];
  const updatedAt = "2026-11-29T18:00:00.123456+00:00";
  const server = {
    registerTool(
      name: string,
      config: { inputSchema: { parse(value: unknown): unknown } },
      handler: Handler,
    ) {
      if (name === "save_website_custom_page")
        invoke = (value) => handler(config.inputSchema.parse(value));
    },
  };
  const client = {
    credentials: { baseUrl: "https://example.com" },
    updateWebsite: async (request: unknown) => {
      requests.push(request);
      return { project: { updated_at: updatedAt } };
    },
  };
  registerWebsiteTools(server as unknown as McpServer, client as unknown as AppLaunchFlowClient);
  assert.ok(invoke);
  const id = "11111111-1111-4111-8111-111111111111";
  const page = { slug: "about", title: "About", markdown: "## Team" };
  assert.throws(() => invoke!({ projectId: id, variantId: id, page }));
  await invoke({ projectId: id, variantId: id, expectedUpdatedAt: updatedAt, page });
  assert.deepEqual(requests, [{ generationId: id, variantId: id, expectedUpdatedAt: updatedAt, customPage: page }]);
});
