import sharp from "sharp";
import { writeFile, readFile } from "node:fs/promises";
const root = new URL("../src/resources/", import.meta.url);
const { apps } = JSON.parse(
  await readFile(new URL("inspiration-catalog.generated.json", root)),
);
const file = new URL("visual-index.json", root);
const index = JSON.parse(await readFile(file, "utf8").catch(() => "{}"));
const queue = apps
  .flatMap((a) =>
    a.screens.map((path, i) => ({
      path,
      id: a.id + "/" + i,
      box: a.orientation === "portrait" ? "230x498" : "498x230",
    })),
  )
  .filter((x) => !index[x.id]);
async function worker() {
  while (queue.length) {
    const { id, path, box } = queue.shift();
    try {
      const r = await fetch(
        "https://is1-ssl.mzstatic.com/image/thumb/" +
          path +
          "/" +
          box +
          "bb.jpg",
        { signal: AbortSignal.timeout(12000) },
      );
      if (!r.ok) throw Error(String(r.status));
      const rgb = await sharp(Buffer.from(await r.arrayBuffer()))
        .resize(4, 8, { fit: "fill" })
        .removeAlpha()
        .toColourspace("srgb")
        .raw()
        .toBuffer();
      index[id] = rgb.toString("base64");
    } catch (e) {
      console.error(id, e.message);
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
await writeFile(
  file,
  JSON.stringify(Object.fromEntries(Object.entries(index).sort())) + "\n",
);
console.log(Object.keys(index).length);
