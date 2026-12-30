import { syncDashboardContracts, dashboardContractsHash } from "./dashboard-contracts.mjs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { syncPickerRelease } from "./picker-release.mjs";

const dashboard = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
if (!dashboard)
  throw new Error(
    "Usage: npm run sync:dashboard -- <dashboard-checkout> [--check]",
  );
const check = process.argv.includes("--check");
const build = spawnSync("npm", ["run", "build:mcp-ui"], {
  cwd: resolve(dashboard),
  stdio: "inherit",
});
if (build.status !== 0) throw new Error("Dashboard picker build failed");
syncDashboardContracts(dashboard, { check });
const hash = dashboardContractsHash();
const manifest = await syncPickerRelease(dashboard, { check });
console.log(
  `Dashboard contracts and all ${Object.keys(manifest.pickers).length} MCP UI bundles are in sync (${hash.slice(0, 12)})`,
);
