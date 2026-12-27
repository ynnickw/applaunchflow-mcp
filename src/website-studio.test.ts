import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const variantId = "00000000-0000-4000-8000-000000000002";
const replaceId = "00000000-0000-4000-8000-000000000003";
const expectedUpdatedAt = "2026-12-25T12:00:00.000Z";
const target = { projectId, variantId };
const revision = { ...target, expectedUpdatedAt };
const project = {
  id: "00000000-0000-4000-8000-000000000004",
  variant_id: variantId,
  updated_at: expectedUpdatedAt,
  owner_id: "hidden-owner",
  is_published: false,
  custom_domain: "launch.example.com",
  document: {
    launch: { stage: "beta" },
    sourceLanguage: "en",
    translations: { de: { copy: { headline: "Hallo" } } },
  },
};
const context = {
  appName: "Demo",
  screenshots: [{ path: "mobile/a.png", device: "phone", url: "signed-url" }],
};
async function fixture(t: TestContext, compact = false) {
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://test.invalid", token: "fixture" },
    { hosted: true, compact },
  );
  const client = new Client({ name: "websites", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  t.after(async () => {
    await client.close();
    await server.close();
  });
  const requests: {
    path: string;
    method: string;
    query: Record<string, string>;
    body: Record<string, unknown>;
  }[] = [];
  const results: Record<string, unknown> = {
    "": { project, context, role: "owner" },
    "/edit": { project },
    "/generate": { project, context },
    "/audience": { replace: [{ id: replaceId, slug: "old" }] },
    "/slug": { available: true, slug: "demo", reason: null },
    "/publish": {
      project: { ...project, is_published: true },
      liveUrl: "https://demo.example.com",
    },
    "/preview": { token: replaceId },
    "/waitlist-count": { total: 7 },
    "/waitlist": {
      total: 7,
      signups: [
        {
          email: "one@example.org",
          created_at: expectedUpdatedAt,
          owner_id: "hidden-owner",
        },
      ],
    },
    "/search-verification": {
      origin: "https://launch.example.com",
      token: "hidden-token",
    },
    "/domain": { domain: null },
  };
  t.mock.method(globalThis, "fetch", async (input: URL, init: RequestInit) => {
    const url = new URL(input);
    assert.equal(url.origin, "https://test.invalid");
    assert.match(url.pathname, /^\/api\/v1\/website(\/|$)/);
    const path = url.pathname.slice("/api/v1/website".length);
    const method = init.method ?? "GET";
    if (method !== "GET")
      assert.ok(new Headers(init.headers).get("Idempotency-Key"));
    requests.push({
      path,
      method,
      query: Object.fromEntries(url.searchParams),
      body: JSON.parse(String(init.body ?? "{}")),
    });
    return Response.json(results[path]);
  });
  const call = async (name: string, args: Record<string, unknown>) =>
    client.callTool({ name, arguments: args });
  const data = async (name: string, args: Record<string, unknown>) => {
    const r = await call(name, args);
    assert.ok(!r.isError, JSON.stringify(r.content));
    const output = r.structuredContent as { data: Record<string, unknown> };
    assert.doesNotMatch(
      JSON.stringify(r),
      /hidden-owner|signed-url|hidden-token/,
    );
    return output.data;
  };
  return { requests, results, call, data, client };
}
test("Website Studio lists sources before creation, generates separately and sends only the requested patch", async (t) => {
  const { requests, results, data, call, client } = await fixture(t);
  const { tools } = await client.listTools();
  assert.ok(tools.some((tool) => tool.name === "publish_website"));
  assert.doesNotMatch(JSON.stringify(tools), /websites:manage/);
  results[""] = { project: null, context };
  assert.deepEqual(
    (await data("get_website", { projectId, view: "assets" })).screenshots,
    [{ path: "mobile/a.png", device: "phone" }],
  );
  assert.deepEqual(requests[0].query, { generationId: projectId });
  const generated = await data("generate_website", {
    projectId,
    screenshotPaths: ["mobile/a.png"],
  });
  assert.equal(generated.variantId, variantId);
  assert.deepEqual(requests[1].body, {
    generationId: projectId,
    screenshotPaths: ["mobile/a.png"],
  });
  const patch = {
    launch: { stage: "soon", template: "bento" },
    hero: { headline: "Join us" },
  };
  await data("update_website", { ...revision, patch });
  assert.deepEqual(requests[2].body, {
    generationId: projectId,
    variantId,
    expectedUpdatedAt,
    patch,
  });
  assert.ok(
    (await call("update_website", { ...revision, patch: { version: 3 } }))
      .isError,
  );
  assert.equal(requests.length, 3);
});
test("Website translation preserves existing locales, reports failures and checks revisions before billing", async (t) => {
  const { requests, results, data, call } = await fixture(t);
  const args = {
    ...revision,
    sourceLanguage: "en",
    targetLanguages: ["fr", "it"],
  };
  results["/translate"] = {
    results: [
      {
        success: true,
        language: "fr",
        copy: { headline: "Salut" },
        sourceHash: "hash",
      },
      { success: false, language: "it", error: "Try again" },
    ],
  };
  const result = await data("translate_website", args);
  assert.deepEqual(result.completed, ["fr"]);
  assert.deepEqual(result.failed, [{ language: "it", error: "Try again" }]);
  assert.deepEqual(requests[2].body.document, {
    ...project.document,
    translations: {
      ...project.document.translations,
      fr: { copy: { headline: "Salut" }, sourceHash: "hash" },
    },
  });
  assert.equal(requests[2].body.expectedUpdatedAt, expectedUpdatedAt);
  results[""] = { project: { ...project, updated_at: "2026-12-26T01:00:00Z" } };
  assert.ok((await call("translate_website", args)).isError);
  assert.equal(requests.length, 4);
});
test("Publication rejects stale, unavailable, unconfirmed or changed targets and returns the live URL", async (t) => {
  const { requests, results, data, call } = await fixture(t);
  const args = {
    ...revision,
    slug: "demo",
    action: "publish",
    confirm: true,
    replaceId,
  };
  const plan = await data("get_website", {
    ...target,
    view: "preflight",
    slug: "demo",
  });
  assert.match(JSON.stringify(plan.checks), /beta destination/);
  for (const change of [
    { confirm: false },
    { replaceId: variantId },
    { expectedUpdatedAt: "2026-12-24T00:00:00Z" },
  ])
    assert.ok((await call("publish_website", { ...args, ...change })).isError);
  results["/slug"] = { available: false, reason: "Taken" };
  assert.ok((await call("publish_website", args)).isError);
  assert.ok(requests.every((r) => r.method === "GET"));
  results["/slug"] = { available: true };
  assert.equal(
    (await data("publish_website", args)).liveUrl,
    "https://demo.example.com",
  );
  assert.deepEqual(requests.at(-1)?.body, {
    generationId: projectId,
    variantId,
    expectedUpdatedAt,
    slug: "demo",
    isPublished: true,
    replaceId,
  });
  results["/publish"] = { project, liveUrl: null };
  await data("publish_website", {
    ...revision,
    action: "unpublish",
    confirm: true,
  });
  assert.deepEqual(requests.at(-1)?.body, {
    generationId: projectId,
    variantId,
    expectedUpdatedAt,
    isPublished: false,
  });
});
test("Compact management preserves approvals and keeps preview credentials in the URL fragment", async (t) => {
  const { requests, data, call } = await fixture(t, true);
  const manage = (action: string, input: Record<string, unknown>) => ({
    action,
    input: { ...target, ...input },
  });
  const preview = await data(
    "manage_website",
    manage("manage_website_preview", { action: "issue", confirm: true }),
  );
  assert.equal(
    preview.previewUrl,
    "https://test.invalid/website-preview#" + replaceId,
  );
  const info = await data(
    "manage_website",
    manage("manage_website_domain", { action: "search_status" }),
  );
  assert.equal(info.hasVerificationToken, true);
  for (const change of [
    { action: "disconnect", domain: "wrong.example.com", confirm: true },
    { action: "connect", domain: "new.example.com" },
  ])
    assert.ok(
      (await call("manage_website", manage("manage_website_domain", change)))
        .isError,
    );
  assert.equal(requests.filter((r) => r.path === "/domain").length, 0);
  await data(
    "manage_website",
    manage("manage_website_domain", {
      action: "connect",
      domain: "new.example.com",
      confirm: true,
    }),
  );
  assert.equal(requests.at(-1)?.body.includeForwarding, false);
  await data(
    "manage_website",
    manage("manage_website_domain", {
      action: "disconnect",
      domain: project.custom_domain,
      confirm: true,
    }),
  );
  assert.equal(requests.at(-1)?.method, "DELETE");
  assert.equal(requests.at(-1)?.body.expectedDomain, project.custom_domain);
});
test("Waitlist totals never read contacts, pages minimize personal data and removal needs approval", async (t) => {
  const { requests, data, call } = await fixture(t);
  assert.deepEqual(
    await data("get_website", { projectId, view: "waitlist_count" }),
    { total: 7 },
  );
  assert.deepEqual(
    requests.map((r) => r.path),
    ["/waitlist-count"],
  );
  const page = await data("list_website_signups", {
    projectId,
    offset: 2,
    limit: 1,
  });
  assert.equal(page.nextOffset, 3);
  assert.deepEqual(requests[1].query, {
    generationId: projectId,
    offset: "2",
    limit: "1",
  });
  const args = { projectId, email: "one@example.org" };
  assert.ok((await call("remove_website_signup", args)).isError);
  assert.equal(requests.length, 2);
  await data("remove_website_signup", { ...args, confirm: true });
  assert.equal(requests[2].method, "DELETE");
  assert.deepEqual(requests[2].body, {
    generationId: projectId,
    email: args.email,
  });
});

test("smart link campaigns distinguish store redirects from website fallbacks and require an approved slug", async (t) => {
  const { results, requests, data, call } = await fixture(t);
  const origin = "https://launch.example.org";
  results["/campaigns"] = {
    origin,
    paid: true,
    apple: "https://apps.apple.com/app/id123",
    google: "",
    campaigns: [{ slug: "launch-2026", apple: 5, google: 0, website: 7 }],
  };
  const name = "manage_website_campaigns";
  const link = { ...target, action: "create", slug: "launch-2026" };
  assert.ok((await call(name, link)).isError);
  assert.ok(
    (
      await call(name, {
        ...link,
        action: "remove",
        slug: "../demo",
        confirm: true,
      })
    ).isError,
  );
  assert.equal(requests.length, 0);
  const created = await data(name, { ...link, confirm: true });
  assert.deepEqual(created.campaigns, [
    {
      slug: "launch-2026",
      url: origin + "/download?campaign=launch-2026",
      redirects: { appStore: 5, googlePlay: 0, website: 7 },
    },
  ]);
  assert.deepEqual(created.destinations, {
    ios: "https://apps.apple.com/app/id123",
    android: origin,
    desktop: origin,
  });
  assert.deepEqual(requests[0].body, {
    generationId: projectId,
    variantId,
    action: "create",
    slug: "launch-2026",
  });
  await data(name, { ...target, action: "list" });
  await data(name, { ...link, action: "remove", confirm: true });
});
test("visibility leaves Google consent in Studio, hides credentials and never applies suggestions silently", async (t) => {
  const { results, requests, data, call } = await fixture(t);
  const name = "manage_website_visibility";
  for (const action of ["connect", "sync", "suggest", "disconnect"])
    assert.ok((await call(name, { ...target, action })).isError);
  assert.equal(requests.length, 0);
  results["/visibility"] = {
    origin: "https://launch.example.org",
    configured: true,
    connected: true,
    credential: "hidden-token",
    report: { traffic: { clicks: 3 } },
  };
  const status = await data(name, { ...target, action: "status" });
  assert.deepEqual(status.report, { traffic: { clicks: 3 } });
  await data(name, { ...target, action: "sync", confirm: true });
  const suggestion = { title: "Demo", description: "App", reason: "Accurate" };
  results["/visibility"] = { suggestion };
  assert.deepEqual(
    await data(name, { ...target, action: "suggest", confirm: true }),
    { suggestion },
  );
  assert.deepEqual(
    requests.map((r) => r.path),
    ["/visibility", "/visibility", "/visibility"],
  );
});
