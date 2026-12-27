import assert from "node:assert/strict";
import test from "node:test";
import { connectTestClient } from "./test-client.js";
import {
  editDocument,
  operation,
  type Doc,
} from "./tools/design-operations.js";
import { groups } from "./compact-catalog.js";
const projectId = "00000000-0000-4000-8000-000000000001",
  variantId = "00000000-0000-4000-8000-000000000002";
const target = { variantId, language: "en" };
const layout = {
  template: "default",
  canvasWidth: 1320,
  canvasHeight: 2868,
  platform: "ios",
  backgroundColor: "#fff",
  screens: [0, 1, 2].map((index) => ({
    index,
    id: "s" + index,
    texts: [
      {
        id: "t",
        type: "title",
        position: { x: 10, y: 20 },
        width: 1200,
        richContent: {
          type: "doc",
          attrs: { defaultFontSize: 180 },
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Demo", marks: [{ type: "bold" }] },
              ],
            },
          ],
        },
      },
    ],
    screenshots: [
      {
        id: "p",
        position: { x: 300, y: 100 },
        scale: 1,
        iosPath: "a.png",
        androidPath: "b.png",
      },
    ],
    illustrations: [{ id: "i", position: { x: 20, y: 40 } }],
  })),
};
const move = { action: "move_by", nodeId: "t", screen: 0, dx: 3 };
async function connect(compact = false) {
  const { client: c, close } = await connectTestClient(
    { baseUrl: "https://test.invalid", token: "fixture" },
    { hosted: true, compact },
  );
  return {
    c,
    call: async (name: string, args: Doc) =>
      (await c.callTool({ name, arguments: args })) as Doc,
    close,
  };
}
test("compact profile preserves action validation, discoverability, read-only boundaries and reduces catalog size", async () => {
  const a = await connect(),
    b = await connect(true);
  try {
    const full = await a.c.listTools(),
      small = await b.c.listTools();
    assert.ok(JSON.stringify(small).length < 0.7 * JSON.stringify(full).length);
    const visible = small.tools.filter(
      (t) => t._meta?.["openai/visibility"] !== "private",
    );
    assert.ok(visible.length <= 75);
    for (const catalog of [full, small]) {
      for (const name of ["list_projects", "generate_promo_video", "get_promo_video_generation", "read_design", "edit_graphics", "inspect_jobs", "list_assets"]) {
        const tool = catalog.tools.find(t=>t.name===name);
        if (tool) assert.equal(tool._meta?.["openai/outputTemplate"], undefined, name);
      }
      for (const name of ["browse_assets","browse_templates","browse_social_templates","browse_promo_concepts","preview_graphics","review_promo_video","plan_promo_motion"]) {
        assert.ok(catalog.tools.find(t=>t.name===name)?._meta?.["openai/outputTemplate"],name);
      }
      for (const name of [
        "open_design",
        "inspect_design",
        "edit_design",
        "preview_design",
        "review_design",
        "save_design",
      ]) {
        assert.ok(
          catalog.tools.some(
            (t) =>
              t.name === name && t._meta?.["openai/visibility"] !== "private",
          ),
          name,
        );
      }
      for (const name of [
        "preview_design",
        "compare_screenshot_designs",
        "preview_screenshot_set",
      ]) {
        const meta = catalog.tools.find((t) => t.name === name)!._meta!;
        assert.match(String(meta["openai/outputTemplate"]), /preview-gallery/);
        assert.equal(
          (meta.ui as Doc).resourceUri,
          meta["openai/outputTemplate"],
        );
      }
    }
    const caps = (await b.call("get_capabilities", {})).structuredContent.data;
    assert.deepEqual(
      new Set(caps.areas.flatMap((area: Doc) => area.tools)),
      new Set(visible.map((t) => t.name)),
    );
    for (const [name, actions] of Object.entries(groups)) {
      const group = small.tools.find((t) => t.name === name)!;
      for (const action of actions) {
        const original = full.tools.find((t) => t.name === action)!;
        assert.equal(
          group.annotations?.destructiveHint,
          original.annotations?.destructiveHint,
        );
        assert.deepEqual(group._meta?.securitySchemes, original._meta?.securitySchemes, action);
        const described = await b.call(name, { action, describe: true });
        assert.equal(described.structuredContent?.success, true, action);
      }
    }
    assert.equal(
      (await b.call("measure_design", { action: "fit_device", input: {} }))
        .isError,
      true,
    );
    const fit = await b.call("measure_design", {
      action: "fit_headline",
      input: {
        text: "Hello",
        width: 300,
        height: 200,
        maxSize: 40,
        font: "Inter",
      },
    });
    assert.equal(
      fit.structuredContent.data.richContent.attrs.defaultFontSize,
      40,
    );
    const tall = await b.call("measure_design", {
      action: "fit_headline",
      input: {
        text: "Track every single habit you want to build today and tomorrow",
        width: 1000,
        height: 1000,
        maxSize: 200,
        font: "Inter",
      },
    });
    const { attrs, content } = tall.structuredContent.data.richContent;
    assert.ok(content.length > 2);
    assert.ok(attrs.defaultFontSize > 100);
  } finally {
    await a.close();
    await b.close();
  }
});
test("semantic batches preserve rich text, coordinates, source captures and overflow dependencies", () => {
  const run = (...ops: Doc[]) =>
    editDocument(
      layout,
      ops.map((o) => operation.parse(o)),
    );
  const out = run(
    move,
    { action: "set_headline", screen: 0, text: "Hello world", autoFit: true },
    { action: "replace_capture", screen: 0, nodeId: "p", path: "c.png" },
    { action: "distribute", screen: 0, nodeIds: ["p", "i", "t"], axis: "x" },
    { action: "align", screen: 0, nodeIds: ["p", "t"], axis: "y" },
  );
  const s = out.doc.screens[0];
  assert.equal(
    s.texts[0].richContent.content[0].content[0].marks[0].type,
    "bold",
  );
  assert.equal(s.illustrations[0].position.x, 156.5);
  assert.equal(s.screenshots[0].iosPath, undefined);
  assert.equal(s.texts[0].position.y, 100);
  assert.equal(layout.screens[0].texts[0].position.x, 10);
  assert.deepEqual(out.affected, [0]);
  assert.deepEqual(
    run({ action: "extend_across_screens", screen: 1, nodeId: "p" }).affected,
    [0, 1, 2],
  );
  assert.deepEqual(
    run({ action: "reorder_screens", order: [2, 1, 0] }).doc.screens.map(
      (s: Doc) => [s.id, s.index],
    ),
    [
      ["s2", 0],
      ["s1", 1],
      ["s0", 2],
    ],
  );
  assert.throws(() => run(move, { ...move, nodeId: "absent" }));
  assert.throws(() => run({ action: "reorder_screens", order: [0, 0, 1] }));
  assert.throws(() =>
    run({
      action: "replace_capture",
      screen: 0,
      nodeId: "p",
      path: "../escape",
    }),
  );
  assert.throws(() =>
    run({
      action: "update_node",
      screen: 0,
      nodeId: "t",
      changes: { id: "other" },
    }),
  );
});
test("shared revisions survive worker changes, reject concurrent edits and stale saves, and retry previews without another mutation", async (t) => {
  const snapshots = new Map<string, Doc>(),
    writes: Doc[] = [];
  let stale = false,
    failRender = false;
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    const body = JSON.parse(String(init.body ?? "{}"));
    if (url.pathname.endsWith("/designs/revisions")) {
      const key = [body.projectId, body.sessionId, body.revision].join("/");
      if (body.snapshot) {
        if (snapshots.has(key))
          return Response.json({ error: "conflict" }, { status: 409 });
        snapshots.set(key, body.snapshot);
        return Response.json({ saved: true });
      }
      return snapshots.has(key)
        ? Response.json({ snapshot: snapshots.get(key) })
        : Response.json({ error: "missing" }, { status: 404 });
    }
    if (url.pathname.endsWith("/screenshots/preview")) {
      if (failRender)
        return Response.json({ error: "unavailable" }, { status: 503 });
      return Response.json({
        previewId: "a".repeat(64),
        status: "ready",
        image: "/9j/2Q==",
        screens: body.screens ?? [0],
      });
    }
    if (init.method === "POST") {
      writes.push(body);
      return Response.json({ success: true });
    }
    if (url.pathname.endsWith("/graphics"))
      return Response.json({
        variantId,
        language: "en",
        revision: "graphics-revision",
        graphics: [
          {
            format: "app_store_header",
            layout: { ...layout, screens: layout.screens.slice(0, 1) },
          },
        ],
      });
    if (url.pathname.endsWith("/promovideo/load"))
      return Response.json({
        revision: "video-revision",
        project: {
          remotion_code: { scenes: [{ type: "hook", id: "demo" }], theme: {} },
        },
      });
    return Response.json({
      language: "en",
      variant_id: variantId,
      mobile_layout: layout,
      tablet_layout: { keep: true },
      format_layouts: { "ios-6.5": layout, "ios-6.1": layout },
      updated_at: stale ? "new" : "old",
    });
  });
  const a = await connect(),
    b = await connect();
  const data = (r: Doc) => {
    assert.ok(!r.isError, r.content[0].text);
    return r.structuredContent.data;
  };
  try {
    const opened = data(await a.call("open_design", { projectId, ...target }));
    assert.equal(opened.document, undefined);
    const ref = { projectId, sessionId: opened.sessionId, revision: 1 };
    const edit = await b.call("edit_design", { ...ref, operations: [move] });
    assert.equal(data(edit).revision, 2);
    assert.equal(edit.content[1].type, "image");
    assert.ok(
      (await a.call("edit_design", { ...ref, operations: [move] })).isError,
    );
    const second = { ...ref, revision: 2 };
    assert.equal(
      data(
        await b.call("edit_design", {
          ...second,
          history: "undo",
          preview: "none",
        }),
      ).revision,
      1,
    );
    assert.equal(
      data(
        await a.call("edit_design", {
          ...ref,
          history: "redo",
          preview: "none",
        }),
      ).revision,
      2,
    );
    const forked = data(await b.call("edit_design", { ...ref, fork:true, preview:"none" }));
    assert.notEqual(forked.sessionId,ref.sessionId);
    assert.equal(forked.forkedFrom,ref.revision);
    const count = snapshots.size;
    data(
      await b.call("edit_design", {
        ...second,
        operations: [move],
        dryRun: true,
      }),
    );
    assert.equal(snapshots.size, count);
    failRender = true;
    assert.equal(
      data(await b.call("edit_design", { ...second, operations: [move] }))
        .revision,
      3,
    );
    failRender = false;
    const compared = await b.call("preview_design", {
      ...second,
      compare: [{ sessionId: ref.sessionId, revision: 3 }],
    });
    assert.equal(data(compared).complete, true);
    const reversed = await b.call("preview_design", {
      ...second,
      revision: 3,
      compare: [{ sessionId: ref.sessionId, revision: 2 }],
    });
    assert.deepEqual(
      data(reversed).items.map((item: Doc) => [item.revision, item.imageIndex]),
      [[2, 0], [3, 1]],
    );
    assert.equal(reversed._meta.previewGallery.rows[1].revision, 3);
    assert.deepEqual(
      reversed.structuredContent.previewManifest.rows.map((row: Doc) => row.label),
      ["Before","Latest draft"],
    );
    assert.deepEqual(
      compared._meta.previewGallery.rows.map((r: Doc) => [r.label, r.revision]),
      [
        ["Before", 2],
        ["Latest draft", 3],
      ],
    );
    assert.deepEqual(
      data(compared).items.map((item: Doc) => [item.label, item.imageIndex]),
      [
        ["A", 0],
        ["B", 1],
      ],
    );
    const partial = data(
      await b.call("preview_design", {
        ...second,
        compare: [{ sessionId: ref.sessionId, revision: 99 }],
      }),
    );
    assert.equal(partial.complete, false);
    assert.equal(partial.items[0].imageIndex, 0);
    assert.equal(partial.items[1].preview.status, "unavailable");
    assert.equal(partial.items[1].imageIndex, undefined);
    assert.equal(
      compared.content.filter((c: Doc) => c.type === "image").length,
      2,
    );
    assert.ok(
      (
        await a.call("save_design", {
          ...second,
          target: { ...target, language: "de" },
        })
      ).isError,
    );
    stale = true;
    assert.ok((await a.call("save_design", { ...second, target })).isError);
    assert.equal(writes.length, 0);
    stale = false;
    data(await a.call("save_design", { ...second, target }));
    assert.equal(writes[0].mobileLayout.screens[0].texts[0].position.x, 13);
    assert.deepEqual(writes[0].tabletLayout, { keep: true });
    assert.equal(writes[0].expectedUpdatedAt, "old");
    assert.equal(writes[0].formatLayouts, undefined);
    const formatTarget = { ...target, format: "ios-6.5" };
    const independent = data(
      await a.call("open_design", { projectId, ...formatTarget }),
    );
    const custom = { projectId, sessionId: independent.sessionId, revision: 1 };
    data(
      await b.call("edit_design", {
        ...custom,
        operations: [move],
        preview: "none",
      }),
    );
    data(
      await a.call("save_design", {
        ...custom,
        revision: 2,
        target: formatTarget,
      }),
    );
    const formatSave = writes.pop()!;
    assert.deepEqual(formatSave.mobileLayout, layout);
    assert.deepEqual(formatSave.formatLayouts["ios-6.1"], layout);
    assert.equal(
      formatSave.formatLayouts["ios-6.5"].screens[0].texts[0].position.x,
      13,
    );
    const inspection = data(
      await b.call("inspect_design", {
        ...second,
        screens: [0],
        nodeId: "t",
        detail: "nodes",
      }),
    );
    assert.equal(inspection.screens.length, 1);
    assert.equal(inspection.screens[0].elements.length, 1);
    assert.equal(inspection.screens[0].elements[0].node.position.x, 13);
    data(await b.call("review_design", second));

    for (const kind of ["video", "graphics"]) {
      const scope = {
        ...target,
        kind,
        ...(kind === "graphics" ? { format: "app_store_header" } : {}),
      };
      const x = data(await a.call("open_design", { projectId, ...scope }));
      const session = { projectId, sessionId: x.sessionId, revision: 1 };
      data(
        await b.call("edit_design", {
          ...session,
          operations:
            kind === "video"
              ? [
                  {
                    action: "update_scene",
                    scene: 0,
                    changes: { durationInFrames: 60 },
                  },
                ]
              : [move],
          preview: "none",
        }),
      );
      data(
        await a.call("save_design", { ...session, revision: 2, target: scope }),
      );
    }
    assert.equal(writes[1].config.scenes[0].durationInFrames, 60);
    assert.equal(writes[2].layout.screens[0].texts[0].position.x, 13);
    assert.deepEqual(
      writes.slice(1).map((write) => write.expectedRevision),
      ["video-revision", "graphics-revision"],
    );
  } finally {
    await a.close();
    await b.close();
  }
});

test("autoFit keeps an explicit line split on a single title", () => {
  const lines = (text: string) =>
    editDocument(layout as Doc, [
      operation.parse({
        action: "set_headline",
        screen: 0,
        text,
        autoFit: true,
        width: 1000,
        maxSize: 140,
      }),
    ]).doc.screens[0].texts[0].richContent.content.map(
      (p: Doc) => p.content[0].text,
    );
  assert.deepEqual(lines("Run\nevery single day"), ["Run", "every single day"]);
  assert.deepEqual(lines("Run every single day"), ["Run every", "single day"]);
});

test("Stacked headlines preserve reading order, separate marks and explicit targeting", () => {
  const input: Doc = structuredClone(layout);
  const first = input.screens[0].texts[0],
    last = structuredClone(first);
  last.id = "line2";
  last.position.y += 200;
  last.richContent.content[0].content[0].marks = [{ type: "italic" }];
  input.screens[0].texts.unshift(last);
  const change = {
    action: "set_headline",
    screen: 0,
    text: "How old is\nyour body?",
    autoFit: true,
  };
  const edit = (op: Doc) =>
    editDocument(input, [operation.parse(op)]).doc.screens[0].texts.map(
      (t: Doc) => t.richContent.content[0].content[0],
    );
  assert.deepEqual(
    edit(change).map((r: Doc) => [r.text, r.marks[0].type]),
    [
      ["your body?", "italic"],
      ["How old is", "bold"],
    ],
  );
  assert.equal(
    edit({ ...change, text: "My daily health score" })
      .reverse()
      .map((r: Doc) => r.text)
      .join(" "),
    "My daily health score",
  );
  assert.equal(
    edit({ ...change, text: "Only", nodeId: "line2" })[1].text,
    "Demo",
  );
  assert.throws(() => edit({ ...change, text: "Ambiguous" }));
  last.position.y = 2000;
  assert.throws(() => edit(change), /nodeId/);
});
test("Resume only the pending preview and isolate short-lived image reuse by credentials, revision and input", async () => {
  const { renderDraft } = await import("./tools/session-preview.js");
  const { AppLaunchFlowClient } = await import("./client/api.js");
  const calls: Doc[] = [];
  const client = new AppLaunchFlowClient({
    baseUrl: "https://test.invalid",
    token: "a",
  });
  const previewId = "a".repeat(64);
  client.renderScreenshotPreview = async (body) => {
    calls.push(body);
    return calls.length < 5
      ? { status: "pending", previewId }
      : { status: "ready", previewId, image: "/9j/2Q==", screens: [0] };
  };
  const run = (key = "one", screens = [0]) =>
    renderDraft(client, { projectId, layout, screens }, key, async () => {});
  assert.equal((await run()).status, "ready");
  assert.equal(calls.length, 5);
  for (const poll of calls.slice(1))
    assert.deepEqual(poll, { projectId, previewId });
  await run();
  assert.equal(calls.length, 5);
  await run("two");
  await run("one", [1]);
  client.credentials.token = "b";
  await run();
  assert.equal(calls.length, 8);
  client.renderScreenshotPreview = async () => ({
    status: "failed",
    previewId,
    reason: "asset_unavailable",
    elementId: "lab",
    screen: 0,
    assetType: "sticker",
  });
  assert.equal((await run("failed")).elementId, "lab");
});
