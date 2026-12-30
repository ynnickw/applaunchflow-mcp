import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const contracts = {
  "index.ts": "packages/mcp-contracts/src/index.ts",
  "mcpWidgetError.ts": "src/shared/lib/mcpWidgetError.ts",
  "languages.ts": "src/shared/config/languages.ts",
  "promoMotionIds.ts": "src/features/promovideo/lib/remotion/motion3d/promoMotionIds.ts",
  "screenshotArtworkFlow.ts": "src/shared/lib/screenshotArtworkFlow.ts",
  "screenshotSelection.ts": "src/shared/config/screenshotSelection.ts",
};
const target = new URL("../src/contracts/", import.meta.url);

export function syncDashboardContracts(dashboard, { check = false } = {}) {
  if (!check) mkdirSync(target, { recursive: true });
  for (const [name, source] of Object.entries(contracts)) {
    const content = readFileSync(resolve(dashboard, source));
    const file = new URL(name, target);
    if (!check) writeFileSync(file, content);
    else if (!readFileSync(file).equals(content))
      throw new Error(
        `Dashboard ${source} changed. Run npm run sync:dashboard -- <dashboard-checkout> and review the changes.`,
      );
  }
}

export function dashboardContractsHash() {
  const hash = createHash("sha256");
  for (const name of Object.keys(contracts))
    hash
      .update(name)
      .update("\0")
      .update(readFileSync(new URL(name, target)))
      .update("\0");
  return hash.digest("hex");
}
