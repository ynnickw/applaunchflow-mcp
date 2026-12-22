import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";
import {
  editDocument,
  operation,
  type Doc,
} from "./tools/design-operations.js";
import { CONSOLIDATED_SPECS } from "./canonical-catalog.js";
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
async function connect() {
  const s = createAppLaunchFlowServer(
    { baseUrl: "https://test.invalid", token: "fixture" },
    { hosted: true },
  );
  const c = new Client({ name: "sessions", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([s.connect(a), c.connect(b)]);
  return {
    c,
    call: async (name: string, args: Doc) =>
      (await c.callTool({ name, arguments: args })) as Doc,
    close: async () => {
      await c.close();
      await s.close();
    },
  };
}
test("canonical catalog preserves typed validation, discoverability, read-only boundaries and compact size", async () => {
  const session = await connect();
  try {
    const listed = await session.c.listTools();
    const visible = listed.tools.filter(
      (t) => t._meta?.["openai/visibility"] !== "private",
    );
    assert.ok(visible.length <= 72);
    const widget = (name: string) =>
      visible.find((t) => t.name === name)?._meta?.["openai/outputTemplate"];
    for (const name of ["list_projects", "generate_promo_video", "inspect_jobs", "list_media", "edit_design"])
      assert.equal(widget(name), undefined, name);
    for (const name of ["browse_assets", "browse_templates", "browse_social_templates", "browse_promo_concepts", "preview_design", "review_promo_video"])
      assert.ok(widget(name), name);
    for (const name of [
      "open_design",
      "inspect_design",
      "edit_design",
      "preview_design",
      "review_design",
      "save_design",
    ]) {
      assert.ok(
        listed.tools.some(
          (t) =>
            t.name === name && t._meta?.["openai/visibility"] !== "private",
        ),
        name,
      );
    }
    for (const name of ["preview_design", "preview_screenshot_set"]) {
      const meta = listed.tools.find((t) => t.name === name)!._meta!;
      assert.match(String(meta["openai/outputTemplate"]), /preview-gallery/);
      assert.equal(
        (meta.ui as Doc).resourceUri,
        meta["openai/outputTemplate"],
      );
    }
    const caps = (await session.call("get_capabilities", {})).structuredContent.data;
    assert.deepEqual(
      new Set(caps.areas.flatMap((area: Doc) => area.tools)),
      new Set(visible.map((t) => t.name)),
    );
    for (const spec of CONSOLIDATED_SPECS) {
      const tool = listed.tools.find((t) => t.name === spec.name)!;
      assert.ok(tool, spec.name);
      assert.equal(
        tool.annotations?.destructiveHint,
        spec.annotations.destructiveHint,
      );
      assert.equal(
        tool.annotations?.readOnlyHint,
        spec.annotations.readOnlyHint,
      );
    }
    assert.equal(
      (await session.call("measure_design", { kind: "fit_device" })).isError,
      true,
    );
    const fit = await session.call("measure_design", {
      kind: "fit_headline",
      text: "Hello",
      width: 300,
      height: 200,
      maxSize: 40,
      font: "Inter",
    });
    assert.equal(
      fit.structuredContent.data.richContent.attrs.defaultFontSize,
      40,
    );
  } finally {
    await session.close();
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
test("shared revisions survive worker changes, branch concurrent edits, reject stale saves, and retry previews without another mutation", async (t) => {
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
        graphics: [
          {
            format: "app_store_header",
            layout: { ...layout, screens: layout.screens.slice(0, 1) },
          },
        ],
      });
    if (url.pathname.endsWith("/promovideo/load"))
      return Response.json({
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
    const branched = data(
      await a.call("edit_design", { ...ref, operations: [move] }),
    );
    assert.notEqual(branched.sessionId, ref.sessionId);
    assert.equal(branched.revision, 1);
    assert.equal(branched.forkedFrom, 1);
    assert.match(branched.note, /Use the returned sessionId/);
    const back = data(
      await b.call("edit_design", {
        projectId,
        sessionId: branched.sessionId,
        revision: 1,
        history: "undo",
        preview: "none",
      }),
    );
    assert.deepEqual([back.sessionId, back.revision], [ref.sessionId, 1]);
    assert.equal(snapshots.size, 3);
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
      ["Before", "Latest draft"],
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
  } finally {
    await a.close();
    await b.close();
  }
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

test("edit_design supports full creative freedom across layout nodes, backgrounds, themes, z-order, dot-notation, and video scenes", () => {
  const richLayout: Doc = structuredClone(layout);
  richLayout.backgroundColor = "#111111";
  richLayout.themeColors = { primary: "#FF7926", background: "#111111" };
  richLayout.screens[0].texts[0].richContent.attrs.defaultColor = "#FF7926";
  richLayout.screens[0].texts[0].richContent.content[0].content[0].marks = [
    { type: "textStyle", attrs: { color: "#ff7926" } },
  ];
  richLayout.screens[0].screenshots[0].model3D = {
    modelId: "iphone-17-pro",
    rotationX: -0.2,
    rotationY: 0.1,
  };

  const edited = editDocument(
    richLayout,
    [
      operation.parse({
        action: "add_node",
        nodeType: "screen",
        node: { id: "s3", screenType: 2 },
      }),
      operation.parse({
        action: "add_node",
        screen: 3,
        nodeType: "screenshot",
        node: {
          id: "shot-3",
          path: "mobile/ios/new.png",
          position: { x: 645, y: 1600 },
          scale: 1,
        },
      }),
      operation.parse({
        action: "add_node",
        screen: 0,
        nodeType: "magnifier",
        node: {
          id: "mag-1",
          screenshotId: "p",
          sourceRegion: { x: 0.2, y: 0.3, width: 0.4, height: 0.2 },
          scale: 1.8,
          position: { x: 600, y: 1200 },
        },
      }),
      operation.parse({
        action: "add_node",
        screen: 0,
        nodeType: "badge",
        node: { id: "badge-1", text: "#1", size: 120, position: { x: 200, y: 200 } },
      }),
      operation.parse({
        action: "add_node",
        screen: 0,
        nodeType: "logo",
        node: { id: "logo-1", path: "logos/icon.png", position: { x: 100, y: 100 } },
      }),
      operation.parse({
        action: "add_node",
        nodeType: "header",
        node: { id: "hdr-1", position: { x: 0, y: 0 }, width: 1290, height: 120 },
      }),
      operation.parse({
        action: "update_node",
        screen: 0,
        nodeId: "p",
        changes: {
          "model3D.rotationY": -0.42,
          "shadow.blur": 24,
        },
      }),
      operation.parse({
        action: "update_node",
        screen: 0,
        nodeId: "t",
        changes: {
          "richContent.attrs.defaultFontSize": 96,
        },
      }),
      operation.parse({
        action: "update_screen",
        screens: [0],
        changes: {
          backgroundColor: "#222222",
          backgroundGradient: { type: "linear", colors: ["#222222", "#333333"], direction: 180 },
        },
      }),
      operation.parse({
        action: "update_layout",
        changes: {
          panoramaBackground: { storagePath: "panoramas/bg.jpg", fitMode: "cover" },
          themePaletteMode: "v2",
        },
      }),
      operation.parse({
        action: "replace_color",
        find: "#FF7926",
        replace: "#7C3AED",
      }),
      operation.parse({
        action: "set_z_order",
        screen: 0,
        nodeId: "badge-1",
        placement: "back",
      }),
      operation.parse({
        action: "delete_node",
        screen: 0,
        nodeId: "i",
      }),
      operation.parse({
        action: "delete_node",
        nodeId: "hdr-1",
      }),
    ],
  );

  assert.equal(edited.doc.screens.length, 4);
  assert.equal(edited.doc.screens[3].index, 3);
  assert.equal(edited.doc.screens[3].screenshots[0].id, "shot-3");
  assert.equal(edited.doc.screens[0].magnifiers[0].id, "mag-1");
  assert.equal(edited.doc.screens[0].logo.id, "logo-1");
  assert.equal(edited.doc.headers.length, 0);
  assert.equal(edited.doc.screens[0].illustrations.length, 0);
  assert.equal(edited.doc.screens[0].screenshots[0].model3D.rotationY, -0.42);
  assert.equal(edited.doc.screens[0].screenshots[0].model3D.rotationX, -0.2);
  assert.equal(edited.doc.screens[0].screenshots[0].shadow.blur, 24);
  assert.equal(edited.doc.screens[0].texts[0].richContent.attrs.defaultFontSize, 96);
  assert.equal(edited.doc.screens[0].texts[0].richContent.attrs.defaultColor, "#7C3AED");
  assert.equal(
    edited.doc.screens[0].texts[0].richContent.content[0].content[0].marks[0].attrs.color,
    "#7C3AED",
  );
  assert.equal(edited.doc.themeColors.primary, "#7C3AED");
  assert.equal(edited.doc.screens[0].backgroundColor, "#222222");
  assert.equal(edited.doc.panoramaBackground.storagePath, "panoramas/bg.jpg");
  assert.equal(edited.doc.themePaletteMode, "v2");
  assert.equal(edited.doc.screens[0].badges[0].zIndex, 1);

  const afterScreenDelete = editDocument(edited.doc, [
    operation.parse({ action: "delete_node", screen: 3 }),
  ]);
  assert.equal(afterScreenDelete.doc.screens.length, 3);

  assert.throws(
    () =>
      editDocument(
        { ...richLayout, screens: [richLayout.screens[0]] },
        [operation.parse({ action: "add_node", nodeType: "screen", node: { id: "extra" } })],
        { singleScreen: true },
      ),
    /exactly one screen/i,
  );

  const videoDoc: Doc = {
    version: 2,
    deviceModelId: "iphone-17-pro",
    theme: { colors: { primary: "#FF7926" }, typography: { fontFamily: "Inter" } },
    scenes: [
      { id: "sc0", type: "hook", duration: 3, content: { appName: "Demo" } },
      { id: "sc1", type: "feature", duration: 4, content: { title: "Fast", phoneScale: 1 } },
    ],
  };
  const editedVideo = editDocument(
    videoDoc,
    [
      operation.parse({
        action: "add_scene",
        scene: { id: "sc2", type: "cta", duration: 3, content: { downloadText: "Get it" } },
      }),
      operation.parse({
        action: "update_scene",
        scene: 1,
        changes: { "content.phoneScale": 1.25, "transition.duration": 18 },
      }),
      operation.parse({
        action: "reorder_scenes",
        order: [0, 2, 1],
      }),
      operation.parse({
        action: "update_theme",
        changes: { "colors.primary": "#00D4AA" },
      }),
      operation.parse({
        action: "update_video",
        changes: { "audioDesign.musicVolume": 0.6, previewFormat: "appStore:6.9" },
      }),
      operation.parse({
        action: "delete_scene",
        scene: 1,
      }),
    ],
    { video: true },
  );
  assert.equal(editedVideo.doc.scenes.length, 2);
  assert.deepEqual(
    editedVideo.doc.scenes.map((s: Doc) => s.id),
    ["sc0", "sc1"],
  );
  assert.equal(editedVideo.doc.scenes[1].content.phoneScale, 1.25);
  assert.equal(editedVideo.doc.scenes[1].transition.duration, 18);
  assert.equal(editedVideo.doc.theme.colors.primary, "#00D4AA");
  assert.equal(editedVideo.doc.audioDesign.musicVolume, 0.6);
  assert.equal(editedVideo.doc.previewFormat, "appStore:6.9");
});
