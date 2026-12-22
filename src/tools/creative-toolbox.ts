import catalog from "../resources/editor-catalog.generated.json" with { type: "json" };
import { SUPPORTED_DEVICES } from "../resources/data.js";

const list = (items: string[]) => items.join(", ");

const families = (kind: string) => catalog.handheldFrames.filter((frame) => frame.family === kind).length;

const elementGroups = Object.entries(
  catalog.designElements.reduce<Record<string, number>>((groups, element) => {
    groups[element.category] = (groups[element.category] ?? 0) + 1;
    return groups;
  }, {}),
).map(([group]) => group);

const models = catalog.devices3d.models.map((model) => {
  const label = "editorLabel" in model && model.editorLabel ? model.editorLabel : model.label;
  return model.finishes.length > 1 ? `${label} (${model.finishes.length} finishes)` : label;
});

export const CREATIVE_TOOLBOX = [
  "Creative toolbox (choose what the concept needs, never all of it):",
  `3D devices ${list(models)}, angled with presets (${list(catalog.devices3d.presets.map((preset) => preset.id).filter((id, i, all) => all.indexOf(id) === i))}) or free rotation, iPhone Duo folded or unfolded, MacBook lid angle;`,
  `${catalog.handheldFrames.length} calibrated hand poses (${families("iphone")} iPhone, ${families("android")} Android, ${families("duo")} Duo, mirrorable, with dim-light and silhouette looks);`,
  `${list(SUPPORTED_DEVICES.watch.map((watch) => watch.label))} frames, a widescreen TV, frameless UI and Android tablet and desktop Play formats;`,
  `social proof as ${list(catalog.socialProof.presentations.map((p) => p.label.toLowerCase()))} (real ones only, solid cards with cardColor), App Store and Google Play badges;`,
  `magnifier spotlights linked to a device or floating, ${catalog.designElements.length} vector elements (${list(elementGroups)}), ${catalog.curatedElements.length} curated illustrations such as ${list(catalog.curatedElements.filter((e) => ["chat-bubbles", "message-card", "notification-bell", "play-button", "stat-card", "progress-ring", "payment-card", "people-group"].includes(e.id)).map((e) => e.label.toLowerCase()))};`,
  "artwork effects (masks, outlines, photo frame, fades, blur, background removal), expressive text (tracking, stroke, highlight boxes), gradients, panoramas and seamless overflow across screens, the project's artwork pack and uploaded assets.",
  "Inspect options with editor_catalog (modes browse, preview and options).",
].join(" ");
