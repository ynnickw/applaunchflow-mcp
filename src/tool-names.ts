const DASHBOARD_NAMES: Array<[RegExp, string]> = [
  [/\bbrowse_editor_catalog\(/g, 'editor_catalog(mode: "browse", '],
  [/\bbrowse_editor_catalog\b/g, "editor_catalog mode browse"],
  [/\blist_assets\b/g, "list_media kind assets"],
  [
    /\blist_(?:source_)?screenshots\b/g,
    "list_media kind source_screenshots",
  ],
  [/\blist_illustrations\b/g, "list_media kind illustrations"],
  [/\blist_fonts\b/g, "list_media kind fonts"],
];

export function currentToolNames(text: string): string {
  return DASHBOARD_NAMES.reduce(
    (result, [name, current]) => result.replace(name, current),
    text,
  );
}
