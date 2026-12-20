type Row = {
  label: string;
  revision?: number;
  image?: string;
  screens?: number[];
  state: string;
  note?: string;
};
type Gallery = {
  saved?: Envelope;
  rows: Row[];
  language?: string;
  device?: string;
};
type Envelope = Record<string, any>;
const root = document.getElementById("root")!;
let gallery: Gallery | undefined,
  selected = -1,
  seq = 1;
const pending = new Map<number, (v: Envelope) => void>();
const send = (message: Envelope) => {
  if (parent !== window)
    parent.postMessage({ jsonrpc: "2.0", ...message }, "*");
};
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  parent: HTMLElement,
  text?: string,
) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}
function button(box: HTMLElement, title: string, action: () => void) {
  const b = el("button", box, title);
  b.onclick = action;
  return b;
}
function valid(image?: string) {
  return (
    typeof image === "string" &&
    image.length < 8000000 &&
    /^\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(image)
  );
}
function label(r: Row) {
  return [r.label, r.revision ? "Revision " + r.revision : ""]
    .filter(Boolean)
    .join(" · ");
}
function render() {
  if (!gallery) return;
  const { rows } = gallery;
  root.replaceChildren();
  const header = el("header", root);
  header.className = "justify-between border-b border-slate-200 px-4 py-3";
  const controls = el("section", header);
  if (rows.length === 1 && !gallery.saved)
    el("strong", controls, label(rows[0])).className =
      "text-base font-bold tracking-tight";
  const screens = rows.find((r) => r.screens?.length)?.screens;
  const same = rows.every(
    (r) => JSON.stringify(r.screens) === JSON.stringify(screens),
  );
  if (screens && screens.length > 1 && same) {
    const choice = el("select", controls);
    choice.ariaLabel = "Select screen";
    choice.add(new Option("Full set", "-1"));
    screens.forEach((n, i) =>
      choice.add(new Option("Screen " + (n + 1), String(i))),
    );
    choice.value = String(selected);
    choice.onchange = () => {
      selected = Number(choice.value);
      render();
    };
  }
  if (gallery.saved && rows[0].state === "ready")
    savedControls(controls, gallery.saved);
  if (!controls.childElementCount) header.remove();
  const main = el("main", root);
  main.className = "bg-slate-50 p-4 gap-3";
  const stacked =
    (selected < 0 && rows.some((r) => (r.screens?.length ?? 0) > 1)) ||
    (rows.length === 3 && innerWidth < 520);
  main.style.setProperty("--cols", String(stacked ? 1 : rows.length));
  for (const row of rows) {
    const fig = el("figure", main);
    if (rows.length > 1)
      el("figcaption", fig, label(row)).className =
        "text-center text-xs font-semibold text-slate-600 mb-2";
    if (!valid(row.image)) {
      el(
        "p",
        fig,
        row.state === "pending"
          ? "Preview is still rendering. Ask in chat to check again."
          : (row.note ??
              (row.state === "no-preview"
                ? "No preview requested."
                : "Preview unavailable. Request the preview again.")),
      );
      continue;
    }
    const stage = el("div", fig);
    stage.className = "stage";
    const count = selected >= 0 && same ? (screens?.length ?? 1) : 1;
    stage.style.overflow = "hidden";
    const img = el("img", stage);
    if (count > 1) {
      img.style.width = count * 100 + "%";
      img.style.marginLeft = -selected * 100 + "%";
      img.style.borderRadius = "0";
    }
    img.alt =
      label(row) +
      (row.screens?.length
        ? " · Screens " + row.screens.map((i) => i + 1).join(", ")
        : "");
    img.onerror = () => {
      stage.replaceChildren();
      el(
        "p",
        stage,
        "The image could not be displayed. Request a fresh preview.",
      );
    };
    img.onload = () => {
      stage.style.maxWidth =
        Math.round(
          (img.naturalWidth / img.naturalHeight / count) *
            (innerWidth <= 485 ? 378 : 438),
        ) + "px";
    };
    img.src = "data:image/jpeg;base64," + row.image;
  }
}
function parse(value: Envelope): Gallery | undefined {
  if (!value) return;
  const meta = value.toolResponseMetadata ?? value;
  const result = meta.mcp_tool_result ?? meta.call_tool_result ?? meta;
  const data = result.structuredContent?.data ?? value.toolOutput?.data;
  const images = (result.content ?? []).filter(
    (c: Envelope) => c.type === "image" && c.mimeType === "image/jpeg",
  );
  const g =
    result._meta?.previewGallery ??
    meta._meta?.previewGallery ??
    meta.previewGallery ??
    value.previewGallery;
  if (g?.rows?.length) return g;
  const manifest =
    result.structuredContent?.previewManifest ??
    value.toolOutput?.previewManifest;
  if (
    manifest?.rows?.length &&
    (images.length || manifest.rows.every((r: Row) => r.state !== "ready"))
  ) {
    return {
      ...manifest,
      rows: manifest.rows.map((r: Envelope) => ({
        ...r,
        image: images[r.imageIndex]?.data,
      })),
    };
  }
  if (images.length) {
    const items =
      data?.items ?? images.map((_: unknown, i: number) => ({ imageIndex: i }));
    return {
      rows: items.map((item: Envelope, i: number) => ({
        label: item.label ?? String.fromCharCode(65 + i),
        revision: item.revision ?? data?.revision,
        state: item.preview?.status ?? "ready",
        image: images[item.imageIndex]?.data,
        screens: item.preview?.screens ?? data?.preview?.screens,
      })),
    };
  }
}
function receive(value: Envelope) {
  const result = parse(value);
  if (
    !result ||
    !Array.isArray(result.rows) ||
    !result.rows.length ||
    result.rows.length > 3
  )
    return;
  gallery = result;
  selected = -1;
  render();
}
function call(name: string, args: Envelope, done: (result: Envelope) => void) {
  const id = ++seq;
  pending.set(id, done);
  const api = (window as any).openai;
  const finish = (out: Envelope) => {
    if (pending.delete(id)) done(out);
  };
  if (typeof api?.callTool === "function")
    Promise.resolve()
      .then(() => api.callTool(name, args))
      .then(finish, () => finish({}));
  else send({ id, method: "tools/call", params: { name, arguments: args } });
  setTimeout(() => finish({}), 30000);
}
function savedControls(controls: HTMLElement, saved: Envelope) {
  const status = el("small", controls);
  const show = (changes: Envelope) => {
    const previous = gallery;
    status.textContent = "Loading…";
    controls
      .querySelectorAll("select,button")
      .forEach((e) => e.setAttribute("disabled", ""));
    const { compact, ...target } = saved;
    call("preview_screenshot_set", { ...target, ...changes }, (result) => {
      if (previous !== gallery) return;
      const next = parse(result);
      if (
        next?.rows[0]?.state === "ready" ||
        next?.rows[0]?.state === "pending"
      )
        receive(result);
      else {
        render();
        el(
          "small",
          root.querySelector("section")!,
          "Unavailable. Showing the previous design.",
        );
      }
    });
  };
  const device = el("select", controls);
  device.ariaLabel = "Device";
  for (const d of ["phone", "tablet", "desktop"])
    device.add(new Option(d[0].toUpperCase() + d.slice(1), d));
  device.value = saved.device ?? "phone";
  device.onchange = () =>
    show({ device: device.value, displaySize: undefined });
  const languageName = (code: string) => (code === "default" ? "Source" : code);
  const languages = button(
    controls,
    languageName(saved.language ?? "Language"),
    () => {
      languages.disabled = true;
      const input = {
        generationId: saved.projectId,
        variantId: saved.variantId,
      };
      call(
        saved.compact ? "read_design" : "list_translations",
        saved.compact ? { action: "list_translations", input } : input,
        (r) => {
          const data = r?.structuredContent?.data ?? r?.data;
          const list = data?.translations ?? data;
          const options = Array.isArray(list)
            ? list
                .map((t) => (typeof t === "string" ? t : t?.language))
                .filter(Boolean)
            : [];
          if (!options.length) {
            languages.disabled = false;
            status.textContent = "Ask in chat for another language.";
            return;
          }
          const selector = el("select", controls);
          selector.ariaLabel = "Language";
          selector.add(new Option("Language", ""));
          for (const l of options) selector.add(new Option(languageName(l), l));
          selector.value = saved.language ?? "";
          languages.remove();
          selector.onchange = () => {
            if (selector.value) show({ language: selector.value });
          };
        },
      );
    },
  );
}
function globals() {
  receive((window as any).openai);
}
window.addEventListener("openai:set_globals", (event) =>
  receive((event as CustomEvent).detail?.globals ?? (window as any).openai),
);
window.addEventListener("message", (event) => {
  if (event.source !== parent || event.data?.jsonrpc !== "2.0") return;
  const { method, id, result, params } = event.data;
  if (method === "ui/notifications/tool-result") receive(params);
  else if (!method && id === 1 && result)
    send({ method: "ui/notifications/initialized", params: {} });
  else if (!method && pending.has(id)) {
    pending.get(id)!(result ?? {});
    pending.delete(id);
  }
});
el("p", root, "Loading preview…");
new ResizeObserver(() =>
  send({
    method: "ui/notifications/size-changed",
    params: { height: Math.ceil(root.getBoundingClientRect().height) },
  }),
).observe(root);
send({
  id: 1,
  method: "ui/initialize",
  params: {
    protocolVersion: "2026-01-26",
    appInfo: { name: "AppLaunchFlow preview", version: "1.0.0" },
    appCapabilities: {},
  },
});
globals();
setTimeout(() => {
  if (!gallery)
    root.textContent =
      "No preview received. Ask for the interactive layout preview.";
}, 12000);
