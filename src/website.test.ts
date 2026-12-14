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

test("website reads distinguish a published site from its unpublished draft changes", async () => {
  let read: ((input: unknown) => Promise<any>) | undefined;
  const server = {
    registerTool(name: string, _config: unknown, handler: typeof read) {
      if (name === "get_website") read = handler;
    },
  };
  const client = {
    credentials: { baseUrl: "https://example.com" },
    getWebsite: async () => ({ project: {
      document, is_published: true, published_at: "2026-10-01T12:00:00Z",
      updated_at: "2026-10-02T12:00:00Z", has_unpublished_changes: true,
      owner_id: "private",
    } }),
  };
  registerWebsiteTools(server as unknown as McpServer, client as unknown as AppLaunchFlowClient);
  assert.ok(read);
  const result = (await read({ projectId: "p", variantId: "v" })).structuredContent.data;
  assert.equal(result.isPublished, true);
  assert.equal(result.hasUnpublishedChanges, true);
  assert.equal(result.publishedAt, "2026-10-01T12:00:00Z");
  assert.equal(result.owner_id, undefined);
});

test("saving a legal page cannot replace a concurrently added custom page", async () => {
  const originalRevision = "2026-11-29T18:00:00.123456+00:00";
  const newRevision = "2026-11-29T18:00:00.234567+00:00";
  const page = { slug: "about", title: "About", markdown: "## Team" };
  const newerDocument = { ...document, customPages: [page] };
  let savedDocument = newerDocument;
  let revision = originalRevision;
  let savePages: ((input: unknown) => Promise<unknown>) | undefined;
  const server = {
    registerTool(name: string, _config: unknown, handler: typeof savePages) {
      if (name === "save_website_pages") savePages = handler;
    },
  };
  const client = {
    credentials: { baseUrl: "https://example.com" },
    getWebsite: async () => ({
      project: {
        document: revision === originalRevision ? document : savedDocument,
        updated_at: revision,
      },
    }),
    updateWebsite: async (request: {
      expectedUpdatedAt?: string;
      document: typeof savedDocument;
    }) => {
      revision = newRevision;
      if (request.expectedUpdatedAt && request.expectedUpdatedAt !== revision) {
        throw new Error("The website draft changed. Read the latest version before saving.");
      }
      savedDocument = request.document;
      return { project: { updated_at: revision } };
    },
  };
  registerWebsiteTools(server as unknown as McpServer, client as unknown as AppLaunchFlowClient);
  assert.ok(savePages);
  const id = "11111111-1111-4111-8111-111111111111";
  const args = { projectId: id, variantId: id, pages: { support: "Updated support" } };

  assert.match(JSON.stringify(await savePages(args)), /website draft changed/);
  assert.deepEqual(savedDocument, newerDocument);

  const stale = await savePages({ ...args, expectedUpdatedAt: originalRevision });
  assert.match(JSON.stringify(stale), /website draft changed/);
  assert.deepEqual(savedDocument, newerDocument);

  const saved = await savePages({ ...args, expectedUpdatedAt: newRevision });
  assert.match(JSON.stringify(saved), /updatedAt/);
  assert.deepEqual(savedDocument.customPages, [page]);
  assert.equal(savedDocument.legal.support, "Updated support");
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
