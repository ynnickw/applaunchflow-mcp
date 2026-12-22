import type { AppLaunchFlowClient } from "../client/api.js";
import {
  editDocument,
  invalid,
  modelFit,
  modelPlatform,
  newScreen,
  type Doc,
  type EditDocumentOptions,
  type Op,
} from "./design-operations.js";

const FRAME_FIELDS = [
  "model3D",
  "variant3D",
  "phoneId",
  "tabletId",
  "desktopId",
  "tvId",
  "watchId",
] as const;
const ENGINE_LAYOUT_FIELDS = new Set([
  "themeColors",
  "themePaletteMode",
  "orientation",
]);
const ARTWORK_IDS = ["annotationId", "curatedElementId"] as const;
const MAX_COMPOSE_OPERATIONS = 100;
const STORE_BADGE = /^\/promovideo\//;
const PHONE_CANVAS = { width: 1290, height: 2796 };

export type Device = "phone" | "tablet" | "desktop";

interface Job {
  kind: "screenshot" | "illustration";
  screen: number;
  id: string;
  source?: Doc;
  type?: "add_node" | "update_node";
  changes?: Doc;
  fitCanvas?: boolean;
}

function fullHex<T>(value: T): T {
  if (typeof value === "string")
    return (
      /^#[0-9a-f]{3}$/i.test(value)
        ? "#" + [...value.slice(1)].map((c) => c + c).join("")
        : value
    ) as T;
  if (Array.isArray(value)) return value.map(fullHex) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, fullHex(item)]),
    ) as T;
  return value;
}

function list(value: unknown): Doc[] {
  return Array.isArray(value) ? value.filter(Boolean) : [];
}

export function classicFrame(shot: Doc): string | undefined {
  if (shot.model3D || shot.variant3D === "none" || shot.tvId) return;
  if (shot.desktopId) return `desktop:${shot.desktopId}`;
  if (shot.watchId) return;
  const variant = shot.variant3D ?? "flat";
  if (shot.tabletId) return `tablet:${shot.tabletId}:${variant}`;
  if (String(variant).startsWith("handheld-")) return;
  return `phone:${shot.phoneId ?? ""}:${variant}`;
}

export function hasClassicFrames(doc: Doc): boolean {
  return list(doc.screens).some((screen) =>
    list(screen.screenshots).some((shot) => classicFrame(shot)),
  );
}

export function hideStoreBadges(source: Doc): { doc: Doc; hidden: string[] } {
  const hidden: string[] = [];
  const screens = list(source.screens).map((screen) => ({
    ...screen,
    ...(screen.illustrations
      ? {
          illustrations: list(screen.illustrations).filter((art) => {
            const badge = STORE_BADGE.test(art.path ?? "");
            if (badge) hidden.push(art.id);
            return !badge;
          }),
        }
      : {}),
  }));
  return { doc: hidden.length ? { ...source, screens } : source, hidden };
}

function shotsById(doc: Doc): Map<string, Doc> {
  return new Map(
    list(doc.screens).flatMap((screen) =>
      list(screen.screenshots).map((shot) => [shot.id as string, shot]),
    ),
  );
}

function frameChanges(before: Doc, after: Doc): Doc | undefined {
  if (before.model3D && after.model3D) return;
  const changed = FRAME_FIELDS.filter((field) =>
    field === "model3D"
      ? Boolean(before.model3D) !== Boolean(after.model3D)
      : before[field] !== after[field],
  );
  return changed.length
    ? Object.fromEntries(
        ["model3D", ...changed].map((field) => [field, after[field] ?? null]),
      )
    : undefined;
}

function hasFrame(shot: Doc): boolean {
  return FRAME_FIELDS.some((field) => shot[field] != null);
}

function newShotJob(
  shot: Doc,
  screen: number,
  convertClassic: boolean,
): Job | undefined {
  const job = { kind: "screenshot" as const, screen, id: shot.id as string };
  const framed = hasFrame(shot);
  if (framed && classicFrame(shot))
    return convertClassic
      ? { ...job, source: { scale: 1, ...structuredClone(shot) } }
      : { ...job, type: "add_node", changes: { scale: 1, ...shot } };
  const handheld = String(shot.variant3D ?? "").startsWith("handheld-");
  if (framed && shot.scale != null && !(handheld && !shot.phoneId) && !shot.tvId)
    return;
  const source: Doc = { ...structuredClone(shot), scale: 1 };
  const changes: Doc = {};
  for (const field of FRAME_FIELDS) {
    delete source[field];
    if (shot[field] != null) changes[field] = shot[field];
  }
  if (framed && !shot.model3D) changes.model3D = null;
  if (shot.scale != null) changes.scale = shot.scale;
  return {
    ...job,
    source,
    fitCanvas: shot.scale == null,
    ...(Object.keys(changes).length ? { type: "update_node", changes } : {}),
  };
}

function artworkJobs(screen: Doc, index: number): Job[] {
  return list(screen.illustrations).flatMap((art): Job[] => {
    if (!ARTWORK_IDS.some((field) => art[field] != null)) return [];
    const { annotationId, curatedElementId, ...source } = art;
    const job = {
      kind: "illustration" as const,
      screen: index,
      id: art.id as string,
    };
    if (!source.path) return [{ ...job, type: "add_node", changes: art }];
    return [
      {
        ...job,
        source,
        type: "update_node",
        changes: {
          ...(annotationId != null ? { annotationId } : {}),
          ...(curatedElementId != null ? { curatedElementId } : {}),
        },
      },
    ];
  });
}

function findJobs(before: Doc, after: Doc, op: Op): Job[] {
  const previous = shotsById(before);
  const keepsScale =
    (op.action === "update_node" || op.action === "apply_style") &&
    "scale" in op.changes;
  return list(after.screens).flatMap((screen, index) => [
    ...list(screen.screenshots).flatMap((shot): Job[] => {
      const source = previous.get(shot.id);
      if (!source) {
        const job = newShotJob(shot, index, op.action === "duplicate");
        return job ? [job] : [];
      }
      const changes = frameChanges(source, shot);
      return changes
        ? [
            {
              kind: "screenshot",
              screen: index,
              id: shot.id,
              source,
              type: "update_node",
              changes: {
                ...changes,
                ...(keepsScale ? { scale: shot.scale } : {}),
              },
            },
          ]
        : [];
    }),
    ...artworkJobs(screen, index),
  ]);
}

function composeTarget(doc: Doc, device: Device) {
  return { platform: doc.platform === "android" ? "android" : "ios", device };
}

async function compose(
  client: AppLaunchFlowClient,
  doc: Doc,
  operations: Doc[],
  device: Device,
) {
  const result = await client.composeScreenshotLayout({
    ...composeTarget(doc, device),
    source: { layout: { ...doc, platform: doc.platform ?? "both" } },
    operations,
  });
  return { layout: result.layout as Doc, warnings: result.warnings ?? [] };
}

const FIELD = { screenshot: "screenshots", illustration: "illustrations" };

async function runJobs(
  client: AppLaunchFlowClient,
  doc: Doc,
  jobs: Job[],
  device: Device,
  warnings: Set<string>,
) {
  for (let at = 0; at < jobs.length; at += MAX_COMPOSE_OPERATIONS) {
    const batch = jobs.slice(at, at + MAX_COMPOSE_OPERATIONS);
    const indexes = [...new Set(batch.map((job) => job.screen))];
    const screens = indexes.map((screen, index) => ({
      id: doc.screens[screen].id,
      index,
      screenType: 0,
      texts: [],
      screenshots: batch.flatMap((job) =>
        job.screen === screen && job.kind === "screenshot" && job.source
          ? [job.source]
          : [],
      ),
      illustrations: batch.flatMap((job) =>
        job.screen === screen && job.kind === "illustration" && job.source
          ? [job.source]
          : [],
      ),
    }));
    const {
      headers: _headers,
      panoramaBackground: _panorama,
      layerGroups: _groups,
      ...shell
    } = doc;
    const result = await compose(
      client,
      { ...shell, screens },
      batch.flatMap((job) =>
        job.type
          ? [
              {
                type: job.type,
                target: {
                  nodeType: job.kind,
                  screens: [indexes.indexOf(job.screen)],
                  ...(job.type === "update_node" ? { nodeId: job.id } : {}),
                },
                changes:
                  job.type === "add_node" ? { node: job.changes } : job.changes,
              },
            ]
          : [],
      ),
      device,
    );
    for (const warning of result.warnings)
      if (!warning.startsWith("Converted Classic frames")) warnings.add(warning);
    for (const job of batch) {
      const resolved = list(
        result.layout.screens[indexes.indexOf(job.screen)]?.[FIELD[job.kind]],
      ).find((node) => node.id === job.id);
      const node = list(doc.screens[job.screen][FIELD[job.kind]]).find(
        (item) => item.id === job.id,
      );
      if (!resolved || !node) invalid(`Could not resolve ${job.id}.`);
      if (job.kind === "illustration") {
        for (const field of ARTWORK_IDS) delete node[field];
        for (const field of Object.keys(resolved))
          if (job.type === "add_node" || field === "path" || field === "layerName")
            node[field] = resolved[field];
        continue;
      }
      for (const field of FRAME_FIELDS)
        if (resolved[field] == null) delete node[field];
        else node[field] = resolved[field];
      const canvas = job.fitCanvas
        ? Math.min(
            doc.canvasWidth / PHONE_CANVAS.width,
            doc.canvasHeight / PHONE_CANVAS.height,
          )
        : 1;
      const model =
        job.changes?.scale == null && !job.source?.model3D
          ? modelFit(resolved.model3D?.modelId)
          : 1;
      node.scale = Math.round(resolved.scale * canvas * model * 1000) / 1000;
    }
  }
}

async function applyLayoutSettings(
  client: AppLaunchFlowClient,
  doc: Doc,
  changes: Doc,
  device: Device,
  warnings: Set<string>,
): Promise<Doc> {
  const theme = Object.entries(changes).filter(
    ([key]) => key.split(".")[0] === "themeColors",
  );
  if (theme.length && !doc.themeColors) {
    const { themeColors } = await composeSettings(
      client,
      doc,
      Object.fromEntries(theme),
      device,
      new Set(),
    );
    if (list(doc.screens).length)
      warnings.add(
        "This design had no theme. Its roles are now set, but existing elements keep their colors. Use replace_color or element colors to recolor them.",
      );
    doc = { ...doc, themeColors };
    changes = Object.fromEntries(
      Object.entries(changes).filter(
        ([key]) => key.split(".")[0] !== "themeColors",
      ),
    );
    if (!Object.keys(changes).length) return doc;
  }
  return composeSettings(client, doc, changes, device, warnings);
}

async function composeSettings(
  client: AppLaunchFlowClient,
  doc: Doc,
  changes: Doc,
  device: Device,
  warnings: Set<string>,
): Promise<Doc> {
  const hidden = new Map<string, unknown>();
  const source = structuredClone(doc);
  for (const screen of list(source.screens))
    for (const shot of list(screen.screenshots))
      if (classicFrame(shot)) {
        hidden.set(shot.id, shot.variant3D);
        shot.variant3D = "none";
      }
  const result = await compose(
    client,
    hideStoreBadges(source).doc,
    [{ type: "update_node", target: { nodeType: "layout" }, changes }],
    device,
  );
  result.warnings.forEach((warning) => warnings.add(warning));
  const next = result.layout;
  if (doc.platform === undefined) delete next.platform;
  for (const [index, screen] of list(doc.screens).entries())
    for (const [at, art] of list(screen.illustrations).entries())
      if (STORE_BADGE.test(art.path ?? ""))
        next.screens[index].illustrations.splice(at, 0, structuredClone(art));
  for (const [id, shot] of shotsById(next)) {
    if (!hidden.has(id)) continue;
    const variant = hidden.get(id);
    if (variant === undefined) delete shot.variant3D;
    else shot.variant3D = variant;
  }
  return next;
}

function touchesPending(op: Op, jobs: Job[]): boolean {
  if (op.action !== "update_node" && op.action !== "add_node") return true;
  if (op.action === "add_node" && op.nodeType === "screen")
    return op.index !== undefined;
  return op.action === "update_node" && jobs.some((job) => job.id === op.nodeId);
}

export async function completeDraft(
  client: AppLaunchFlowClient,
  source: Doc,
  device: Device,
  warnings: Set<string>,
): Promise<Doc> {
  const doc = fullHex(structuredClone(source));
  doc.screens = list(doc.screens).map((screen, index) => ({
    ...newScreen(
      { id: `screen-${index + 1}`, ...screen },
      doc,
      warnings,
      true,
    ),
    index,
  }));
  const classic = list(doc.screens).flatMap((screen) =>
    list(screen.screenshots).filter(
      (shot) => classicFrame(shot) && hasFrame(shot),
    ),
  ).length;
  const jobs = list(doc.screens).flatMap((screen, index) => [
    ...list(screen.screenshots).flatMap((shot) => {
      const job = newShotJob(shot, index, true);
      return job ? [job] : [];
    }),
    ...artworkJobs(screen, index),
  ]);
  await runJobs(client, doc, jobs, device, warnings);
  if (classic)
    warnings.add(
      `Converted ${classic} Classic 2D frame(s) to 3D devices. Check device size and pose in the preview.`,
    );
  return doc;
}

export async function applyDesignOperations(
  client: AppLaunchFlowClient,
  source: Doc,
  operations: Op[],
  options: EditDocumentOptions & { device?: Device } = {},
): Promise<{ doc: Doc; affected: number[]; warnings: string[] }> {
  const { device = "phone", ...edit } = options;
  if (edit.video) return editDocument(source, operations, edit);
  operations = operations.map((op) =>
    op.action === "replace_color" ? op : fullHex(op),
  );
  let doc = structuredClone(source);
  let jobs: Job[] = [];
  const affected = new Set<number>();
  const warnings = new Set<string>();
  const flush = async () => {
    if (!jobs.length) return;
    const pending = jobs;
    jobs = [];
    await runJobs(client, doc, pending, device, warnings);
  };
  for (const op of operations) {
    if (touchesPending(op, jobs)) await flush();
    let settings: Doc | undefined;
    let local: Op | undefined = op;
    if (op.action === "update_layout") {
      const entries = Object.entries(op.changes);
      const remote = entries.filter(
        ([key, value]) =>
          ENGINE_LAYOUT_FIELDS.has(key.split(".")[0]!) &&
          !(value === null && key !== "orientation"),
      );
      if (remote.length) {
        settings = Object.fromEntries(remote);
        const rest = entries.filter((entry) => !remote.includes(entry));
        local = rest.length
          ? { ...op, changes: Object.fromEntries(rest) }
          : undefined;
      }
    }
    if (local) {
      const result = editDocument(doc, [local], edit);
      result.warnings.forEach((warning) => warnings.add(warning));
      result.affected.forEach((index) => affected.add(index));
      const found = findJobs(doc, result.doc, local).filter(
        (job) =>
          !jobs.some(
            (pending) =>
              pending.kind === job.kind &&
              pending.screen === job.screen &&
              pending.id === job.id,
          ),
      );
      doc = result.doc;
      jobs.push(...found);
    }
    if (settings) {
      await flush();
      doc = await applyLayoutSettings(client, doc, settings, device, warnings);
      list(doc.screens).forEach((_, index) => affected.add(index));
    }
  }
  await flush();
  const previous = shotsById(source);
  for (const [id, shot] of shotsById(doc)) {
    const { modelId } = shot.model3D ?? {};
    const platform = modelPlatform(modelId);
    if (
      platform &&
      ["ios", "android"].includes(doc.platform) &&
      platform !== doc.platform &&
      previous.get(id)?.model3D?.modelId !== modelId
    )
      warnings.add(
        `This is ${doc.platform === "ios" ? "an iOS" : "an Android"} design, so phones render as ${doc.platform === "ios" ? "an iPhone" : "a Pixel"} and ${modelId} is not shown.`,
      );
  }
  return {
    doc,
    affected: [...affected]
      .filter((index) => index < doc.screens.length)
      .sort((a, b) => a - b),
    warnings: [...warnings],
  };
}
