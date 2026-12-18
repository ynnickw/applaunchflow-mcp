import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const landing = resolve(process.env.APPLAUNCHFLOW_LANDING_PATH || resolve(root, '../applaunchflow-landing'));
const output = resolve(root, 'src/resources/inspiration-catalog.generated.json');
const check = process.argv.includes('--check');

const read = (path) => readFile(resolve(landing, path), 'utf8');

async function loadTaxonomy() {
  const source = await read('src/data/inspiration.ts');
  const templates = JSON.parse(await read('src/data/dashboard-screenshot-templates.json')).templates;
  const dir = await mkdtemp(join(tmpdir(), 'alf-inspiration-'));
  try {
    await writeFile(join(dir, 'catalog.mjs'), `export const screenshotTemplateCatalog = ${JSON.stringify(templates)};`);
    const js = ts.transpileModule(source.replace('@/lib/screenshotTemplateCatalog', './catalog.mjs'), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    await writeFile(join(dir, 'inspiration.mjs'), js);
    return await import(pathToFileURL(join(dir, 'inspiration.mjs')).href);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const describe = (entries) => Object.fromEntries(
  Object.entries(entries).map(([id, [label, guidance]]) => [id, { label, guidance }]),
);

const sets = JSON.parse(await read('src/data/inspiration-sets.json'));
const remaining = JSON.parse(await read('src/data/inspiration-screens.json'));
const { categories, styles, designs } = await loadTaxonomy();

const apps = sets.map((set) => {
  const screens = [...set.covers, ...(remaining[set.id] ?? [])];
  if (!designs.some((design) => design.id === set.template)) throw new Error(`Unknown template ${set.template} for ${set.id}`);
  if (!Object.hasOwn(categories, set.category)) throw new Error(`Unknown category ${set.category} for ${set.id}`);
  for (const tag of set.tags) if (!Object.hasOwn(styles, tag)) throw new Error(`Unknown style ${tag} for ${set.id}`);
  if (new Set(screens).size !== screens.length) throw new Error(`Duplicate screenshots for ${set.id}`);
  return {
    id: set.id,
    name: set.name,
    developer: set.developer,
    category: set.category,
    tags: set.tags,
    templateId: set.template,
    orientation: set.orientation,
    icon: set.icon,
    screens,
    ...(set.note ? { note: set.note } : {}),
    ...(set.award ? { award: set.award } : {}),
    ...(set.chart ? { chart: set.chart } : {}),
  };
});
if (new Set(apps.map((app) => app.id)).size !== apps.length) throw new Error('Duplicate app ids');

const body = {
  source: 'applaunchflow-landing src/data/inspiration-sets.json, inspiration-screens.json, inspiration.ts',
  storefront: 'us',
  imageHost: 'https://is1-ssl.mzstatic.com/image/thumb/',
  categories: describe(categories),
  styles: describe(styles),
  templates: designs.map(({ id, name, description, categories: fits, styles: looks, lesson }) => ({
    id, name, description, categories: fits, styles: looks, lesson,
  })),
  apps,
};
const version = createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 12);
const next = `${JSON.stringify({ formatVersion: 1, version, ...body })}\n`;

if (check) {
  const current = await readFile(output, 'utf8').catch(() => '');
  if (current !== next) {
    console.error('Inspiration catalog is stale. Run npm run sync:inspiration.');
    process.exit(1);
  }
  console.log(`Inspiration catalog ${version} is current.`);
} else {
  await writeFile(output, next);
  const screens = apps.reduce((sum, app) => sum + app.screens.length, 0);
  console.log(`Wrote ${apps.length} apps, ${screens} screenshots, catalog ${version}.`);
}
