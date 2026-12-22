import assert from "node:assert/strict";
import test from "node:test";
import {
  createCatalogRefresh,
  normalizePreviewCall,
} from "./catalog-refresh.js";

test("a new deployment nudges an old connection once and leaves fresh discovery alone", () => {
  const notify = createCatalogRefresh();
  assert.equal(notify("a", "initialize", false), false);
  assert.equal(notify("a", "tools/list", false), false);
  assert.equal(notify("a", "tools/call", false), false);
  assert.equal(notify("b", "tools/call", false), true);
  assert.equal(notify("b", "tools/call", false), false);
  assert.equal(notify("a", "tools/call", false, "compact"), true);
  assert.equal(notify("a", "tools/call", false, "compact"), false);
  assert.equal(notify("a", "tools/call", true), true);
  assert.equal(notify("a", "tools/call", true), false);
  assert.equal(createCatalogRefresh()("a", "tools/call", false), true);
});

test("legacy draft sizing is ignored without retargeting current previews or writes", () => {
  const call = (name: string, args: unknown) => ({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name, arguments: args },
  });
  const draft = {
    projectId: "p",
    layout: { screens: [] },
    platform: "android",
    screens: [2],
  };
  assert.deepEqual(
    normalizePreviewCall(call("preview_layout", { ...draft, maxEdge: 1400 })),
    call("preview_screenshot_set", draft),
  );
  for (const request of [
    call("preview_layout", { projectId: "p", maxEdge: 256 }),
    call("preview_layout", { ...draft, maxEdge: -1 }),
    call("preview_screenshots", draft),
    call("save_layout", { ...draft, maxEdge: 1400 }),
    call("preview_layout", draft),
    call("preview_screenshots", null),
  ])
    assert.equal(normalizePreviewCall(request), request);
});
