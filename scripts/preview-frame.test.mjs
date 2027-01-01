import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const script = readFileSync(new URL("../build/ui/preview-frame.js", import.meta.url), "utf8");
const projectId = "00000000-0000-4000-8000-000000000001";
const previewId = "a".repeat(64);
const pending = { state: "pending", projectId, previewId, label: "Draft" };
const ready = { state: "ready", image: "/9j/2Q==", screens: [0] };
const result = (...rows) => ({ _meta: { previewGallery: { rows } } });

function frame(openai) {
  const timers = [], requests = [], events = {};
  const node = tag => ({
    tag, children: [], style: { setProperty() {} }, classList: { add() {} },
    setAttribute() {}, remove() {}, querySelector() {},
    append(child) { this.children.push(child); },
    replaceChildren() { this.children = []; },
  });
  const root = node("root");
  const parent = { postMessage(message) {
    if (message.method === "tools/call") requests.push(message);
  }};
  const window = { openai, addEventListener(name, handler) { events[name] = handler; } };
  runInNewContext(script.replace("export {};", ""), {
    window, parent, ResizeObserver: class { observe() {} },
    document: { getElementById: () => root, createElement: node },
    setTimeout(fn, ms) { if (ms < 30000) timers.push(fn); },
  });
  const send = data => events.message({ source: parent, data: { jsonrpc: "2.0", ...data } });
  const nodes = item => [item, ...item.children.flatMap(nodes)];
  return {
    requests, timers, tick: () => timers.shift()(),
    receive: params => send({ method: "ui/notifications/tool-result", params }),
    reply: (id, result) => send({ id, result }),
    find: tag => nodes(root).filter(n => n.tag === tag),
  };
}

test("ChatGPT refreshes once in place despite replayed globals", async () => {
  const calls = [];
  const f = frame({ ...result(pending), callTool(name, args) {
    calls.push([name, { ...args }]);
    return result(ready);
  }});
  f.receive(result(pending));
  f.tick();
  await new Promise(resolve => setImmediate(resolve));
  f.receive(result(pending));
  assert.deepEqual(calls, [["get_screenshot_preview", { projectId, previewId }]]);
  assert.equal(f.find("img")[0].src, "data:image/jpeg;base64,/9j/2Q==");
  assert.equal(f.timers.length, 0);
});

test("MCP bridge bounds checks, offers an inline retry and ignores stale replies", () => {
  const f = frame();
  f.receive(result(ready, pending));
  for (let i = 0; i < 3; i++) {
    f.tick();
    const request = f.requests[i];
    assert.equal(request.params.name, "get_screenshot_preview");
    f.reply(request.id, result(pending));
  }
  assert.equal(f.timers.length, 0);
  assert.equal(f.find("img").length, 1);
  f.find("button")[0].onclick();
  f.receive(result({ ...pending, previewId: "b".repeat(64) }));
  f.reply(f.requests[3].id, result(ready));
  assert.equal(f.find("img").length, 0);
  f.tick();
  f.reply(f.requests[4].id, result({state: "failed", notice: "Preview expired."}));
  assert.equal(f.find("p")[0].textContent, "Preview expired.");
  assert.equal(f.timers.length, 0);
});
