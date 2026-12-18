import sharp from "sharp";
import { writeFile, readFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
const cache = homedir() + "/.cache/alf-inspiration/screens/";
await mkdir(cache, { recursive: true });
const { apps } = JSON.parse(
  await readFile(
    new URL(
      "../src/resources/inspiration-catalog.generated.json",
      import.meta.url,
    ),
  ),
);
const queue = apps.flatMap((a) =>
  a.screens.map((path) => ({
    path,
    box: a.orientation === "portrait" ? "230x498" : "498x230",
  })),
);
let done = 0;
async function worker() {
  while (queue.length) {
    const { path, box } = queue.shift();
    const file =
      cache + createHash("sha256").update(path).digest("hex") + ".jpg";
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const bytes = await readFile(file).catch(() => null);
        if (bytes && !attempt) await sharp(bytes).stats();
        else {
          const r = await fetch(
            "https://is1-ssl.mzstatic.com/image/thumb/" +
              path +
              "/" +
              box +
              "bb.jpg",
            { signal: AbortSignal.timeout(15000) },
          );
          if (!r.ok) throw Error(String(r.status));
          const data = Buffer.from(await r.arrayBuffer());
          await sharp(data).stats();
          await writeFile(file, data);
        }
        if (++done % 250 === 0) console.log(done);
        break;
      } catch (e) {
        if (attempt === 4) throw e;
        await wait(1000 * 2 ** attempt + Math.random() * 500);
      }
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
console.log(done);
