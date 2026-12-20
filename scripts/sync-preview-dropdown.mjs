import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";

const dashboard = resolve(
  process.env.APPLAUNCHFLOW_DASHBOARD_PATH ?? "../applaunchflow",
);
const script = execFileSync(
  resolve(dashboard, "node_modules/.bin/esbuild"),
  [
    "--bundle",
    "--minify",
    "--jsx=automatic",
    "--loader=tsx",
    "--global-name=PreviewDropdown",
    '--define:process.env.NODE_ENV="production"',
    "--tsconfig=tsconfig.json",
  ],
  {
    cwd: dashboard,
    input: `
    import { createRoot } from "react-dom/client";
    import Dropdown from "./src/shared/ui/Dropdown";
    export function mount(container,props) {
      const root = createRoot(container);
      const update = options => root.render(<Dropdown {...props} options={options} variant="toolbar" hideLabel minMenuWidth={160} className="min-w-0 max-w-full" />);
      update(props.options);
      return {update,dispose:()=>root.unmount()};
    }
  `,
  },
);
writeFileSync(
  new URL("../picker-release/preview-dropdown.js.gz", import.meta.url),
  gzipSync(script, { level: 9 }),
);
