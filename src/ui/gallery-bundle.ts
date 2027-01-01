import { gunzipSync } from "node:zlib";
import { loadPickerBundle } from "./picker-bundle.js";
import { readFile } from "node:fs/promises";

export async function galleryBundle() {
  return {
    script:
      (await dropdownScript()) +
      "\n" +
      (await readFile(new URL("./preview-frame.js", import.meta.url), "utf8")),
    style: (await loadPickerBundle("project-list")).style + styles,
  };
}

let dropdown: Promise<string> | undefined;
function dropdownScript() {
  return (dropdown ??= readFile(
    new URL("../../picker-release/preview-dropdown.js.gz", import.meta.url),
  ).then((bytes) => gunzipSync(bytes).toString("utf8")));
}
const styles = `
html,body,#root{background:transparent;color-scheme:light dark}
section{width:100%}
figure{margin:0}
.render-status{display:flex;align-items:center;gap:8px;font-size:13px;padding:4px 0;flex-wrap:wrap}
.render-status button{text-decoration:underline;color:inherit}
.comparison{max-width:560px;margin:auto}
.comparison figcaption{text-align:center}
details{margin:0 8px 6px}
summary{cursor:pointer;width:fit-content;font-size:13px;color:var(--color-slate-600);padding:6px 4px}
@media(prefers-color-scheme:dark){summary{color:#cbd5e1}}
figcaption{font-size:13px;font-weight:600;margin-bottom:5px}
@media(prefers-color-scheme:dark){figcaption,header strong,p{color:#cbd5e1}}
header,section{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
small:empty{display:none}
button{cursor:pointer}
button:disabled{cursor:default}
:focus-visible{outline:2px solid var(--color-blue-500);outline-offset:-2px}
main{display:grid;grid-template-columns:minmax(0,1fr)}
figure{min-width:0}
.stage{max-width:calc(var(--ratio) * 360px);display:flex;margin:auto}
.stage>div{flex:1 1 0;min-width:0;overflow:hidden}
.stage img{display:block;width:100%;height:auto;max-width:none}
p{padding:16px;text-align:center;color:var(--color-slate-600);overflow-wrap:anywhere}
@media(max-width:485px){.stage{max-width:calc(var(--ratio) * 310px)}header{padding:8px 12px}main{padding:8px 12px;gap:8px}section button{font-size:12px;padding-inline:8px;gap:4px}}
`;
