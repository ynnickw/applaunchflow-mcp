type Row = {
  label: string;
  revision?: number;
  image?: string;
  screens?: number[];
  state: string;
  note?: string;
  notice?: string;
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
type Choice = { value: string; label: string };
declare const PreviewDropdown: {
  mount(
    container: HTMLElement,
    props: {
      label: string;
      value: string;
      placeholder: string;
      options: Choice[];
      onChange: (value: string) => void;
    },
  ): { update: (options: Choice[]) => void; dispose: () => void };
};
const menus: Array<() => void> = [];
function dropdown(
  box: HTMLElement,
  label: string,
  value: string,
  options: Choice[],
  onChange: (value: string) => void,
) {
  const host = el("div", box);
  host.className = "min-w-0 max-w-full";
  const menu = PreviewDropdown.mount(host, {
    label,
    value,
    placeholder: label,
    options,
    onChange,
  });
  menus.push(menu.dispose);
  return { host, update: menu.update };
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
  for (const dispose of menus.splice(0)) dispose();
  const expanded = root.querySelector("details")?.open;
  root.replaceChildren();
  const main = el("main", root);
  main.className = "p-2 gap-3";
  const details = el("details", root);
  details.open = !!expanded;
  el("summary", details, "Preview options");
  const header = el("header", details);
  header.className = "justify-between py-1";
  const controls = el("section", header);
  if (
    rows.length === 1 &&
    !gallery.saved &&
    /draft|dry run|branch/i.test(rows[0].label)
  )
    el("strong", main, label(rows[0])).className = "text-sm font-semibold";
  const screens = rows.find((r) => r.screens?.length)?.screens;
  const same = rows.every(
    (r) => JSON.stringify(r.screens) === JSON.stringify(screens),
  );
  if (
    rows.length > 1 &&
    (selected >= 0 || rows.every((row) => row.screens?.length === 1))
  ) {
    main.style.gridTemplateColumns = `repeat(${rows.length},minmax(0,1fr))`;
    main.classList.add("comparison");
  }
  if (screens && screens.length > 1 && same) {
    dropdown(
      controls,
      "Select screen",
      String(selected),
      [
        { value: "-1", label: "Full set" },
        ...screens.map((n, i) => ({
          value: String(i),
          label: "Screen " + (n + 1),
        })),
      ],
      (value) => {
        selected = Number(value);
        render();
      },
    );
  }
  if (gallery.saved && rows[0].state === "ready")
    savedControls(controls, gallery.saved);
  if (!controls.childElementCount) details.remove();
  for (const row of rows) {
    const fig = el("figure", main);
    if (rows.length > 1) el("figcaption", fig, label(row));
    if (!valid(row.image)) {
      el(
        "p",
        fig,
        row.state === "pending"
          ? "Preview is still rendering. Ask in chat to check again."
          : (row.notice ??
              row.note ??
              (row.state === "no-preview"
                ? "No preview requested."
                : "Preview unavailable. Request the preview again.")),
      );
      continue;
    }
    const stage = el("div", fig);
    stage.className = "stage";
    stage.style.setProperty("--ratio", "0.46");
    const count = row.screens?.length || 1;
    const visible = selected >= 0 ? 1 : count;
    const tile = el("div", stage);
    const img = el("img", tile);
    img.style.width = count * 100 + "%";
    img.style.marginLeft = -Math.max(0, selected) * 100 + "%";
    img.alt =
      label(row) +
      (row.screens?.length
        ? " · Screens " +
          (selected >= 0 ? [row.screens[selected]] : row.screens)
            .map((i) => i + 1)
            .join(", ")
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
      const ratio = img.naturalWidth / img.naturalHeight / count;
      stage.style.setProperty("--ratio", String(ratio * visible));
      stage.style.gap = "min(6px, " + 9 / visible + "%)";
      tile.style.borderRadius = Math.min(15, 3.5 / ratio) + "% / 3.5%";
      for (let i = 1; i < visible; i++) {
        const copy = el("div", stage);
        copy.style.borderRadius = tile.style.borderRadius;
        const slice = img.cloneNode() as HTMLImageElement;
        slice.alt = "";
        slice.style.marginLeft = -i * 100 + "%";
        copy.append(slice);
      }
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
      rows: (items[0]?.sessionId &&
      items.every(
        (item: Envelope) =>
          item.sessionId === items[0].sessionId &&
          Number.isInteger(item.revision),
      )
        ? [...items].sort((a, b) => a.revision - b.revision)
        : items
      ).map((item: Envelope, i: number) => ({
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
      .querySelectorAll("button")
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
  dropdown(
    controls,
    "Device",
    saved.device ?? "phone",
    ["phone", "tablet", "desktop"].map((value) => ({
      value,
      label: value[0].toUpperCase() + value.slice(1),
    })),
    (device) => show({ device, displaySize: undefined }),
  );
  const names = new Intl.DisplayNames(["en"], { type: "language" });
  function languageName(code: string) {
    if (code === "default") return "Source";
    try {
      return names.of(code.replaceAll("_", "-")) ?? code;
    } catch {
      return code;
    }
  }
  const current = saved.language ?? "";
  const initial = current
    ? [{ value: current, label: languageName(current) }]
    : [];
  const languages = dropdown(
    controls,
    "Language",
    current,
    initial,
    (language) => {
      if (language && language !== current) show({ language });
    },
  );
  let requested = false;
  function loadLanguages() {
    if (requested) return;
    requested = true;
    languages.update([{ value: "", label: "Loading…" }]);
    const input = { generationId: saved.projectId, variantId: saved.variantId };
    call(
      saved.compact ? "read_design" : "list_translations",
      saved.compact ? { action: "list_translations", input } : input,
      (r) => {
        if (!languages.host.isConnected) return;
        const data = r?.structuredContent?.data ?? r?.data;
        const list = data?.translations ?? data;
        const codes: string[] = Array.isArray(list)
          ? list
              .map((t) => (typeof t === "string" ? t : t?.language))
              .filter((v) => typeof v === "string" && v)
          : [];
        requested = codes.length > 0;
        languages.update(
          requested
            ? [...new Set([current, ...codes].filter(Boolean))].map(
                (value) => ({ value, label: languageName(value) }),
              )
            : [{ value: "", label: "Unavailable" }],
        );
        status.textContent = requested
          ? ""
          : "Ask in chat for another language.";
      },
    );
  }
  languages.host.addEventListener("click", loadLanguages, true);
  languages.host.addEventListener(
    "keydown",
    (event) => {
      if (["ArrowDown", "ArrowUp"].includes(event.key)) loadLanguages();
    },
    true,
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
