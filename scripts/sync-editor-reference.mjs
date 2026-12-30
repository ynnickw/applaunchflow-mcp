import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const dashboard = resolve(process.env.APPLAUNCHFLOW_DASHBOARD_PATH || resolve(root, '../applaunchflow'));
const sources = [
  ['layout', 'src/types/layout.ts'],
  ['layout', 'src/shared/validation/layout-schema.ts'],
  ['layout', 'src/shared/validation/artworkSchemas.ts'],
  ['layout', 'src/shared/validation/screenAppearance.ts'],
  ['layout', 'src/shared/config/phoneFormats.ts'],
  ['layout', 'src/features/editor-export/phoneFormats.ts'],
  ['layout', 'src/shared/utils/screenshotOrientation.ts'],
  ['layout', 'src/features/shared-editor/lib/layout/fontFamily.ts'],
  ['transforms', 'src/server/mcp/layout-transform-contract.ts'],
  ['transforms', 'src/server/export/screenshotPreviewPlan.ts'],
  ['graphics', 'src/features/graphics-editor/types.ts'],
  ['graphics', 'src/features/graphics-editor/lib/formats.ts'],
  ['graphics', 'src/features/graphics-editor/lib/socialLayoutValidation.ts'],
  ['graphics', 'src/features/graphics-editor/lib/platformSwap.ts'],
  ['graphics', 'src/features/graphics-editor/lib/exportLayouts.ts'],
  ['graphics', 'src/app/api/mcp/transform-graphics/apiSchema.ts'],
  ['graphics', 'src/app/api/graphics/settings/apiSchema.ts'],
  ['graphics', 'src/server/graphics/renderSchema.ts'],
  ['promoVideo', 'src/features/promovideo/lib/remotion/config/schema.ts'],
  ['promoVideo', 'src/features/promovideo/lib/remotion/choreography/presets.ts'],
  ['promoVideo', 'src/features/promovideo/lib/remotion/choreography/types.ts'],
  ['promoVideo', 'src/features/promovideo/lib/configSchema.ts'],
  ['promoVideo', 'src/features/promovideo/lib/remotion/utils/dimensions.ts'],
  ['promoVideo', 'src/features/promovideo/lib/soundEffects.ts'],
  ['promoVideo', 'src/features/promovideo/lib/transitions.ts'],
  ['promoVideo', 'src/features/promovideo/lib/remotion/config/transitionNaming.ts'],
  ['promoVideo', 'src/features/promovideo/lib/remotion/motion3d/promoMotionIds.ts'],
  ['promoVideo', 'src/features/promovideo/lib/fontFamilies.ts'],
  ['promoVideo', 'src/app/api/promovideo/create-device-only/requestSchema.ts'],
  ['promoVideo', 'src/shared/validation/projectPath.ts', ['projectPathSchema']],
  ['promoVideo', 'src/app/api/promovideo/generate-motion/apiSchema.ts'],
  ['promoVideo', 'src/features/promovideo/lib/deviceOnlyVideo.ts', ['DEFAULT_DEVICE_ONLY_MOTION', 'DEVICE_ONLY_PHONE_MODELS', 'DeviceOnlyRecording']],

  ['shared', 'src/features/mockups/config.ts', ['IPHONE_18_FINISH_KEYS', 'IPHONE_17_FINISH_KEYS', 'IPHONE_FINISH_KEYS', 'PIXEL_FINISH_KEYS', 'PIXEL_11_FINISH_KEYS', 'PIXEL_10_FINISH_KEYS', 'IPHONE_DUO_FINISH_KEYS']],
  ['shared', 'src/shared/config/backgroundMusic.ts'],
  ['shared', 'packages/mcp-contracts/src/index.ts'],
  ['shared', 'src/shared/config/languages.ts', ['SUPPORTED_LANGUAGES', 'SUPPORTED_LANGUAGE_CODES']],
  ['shared', 'src/shared/config/screenshotSelection.ts'],
  ['shared', 'src/shared/validation/schemas.ts', ['appPlatformSchema', 'languageCodeSchema']],
  ['shared', 'src/features/templates-core/utils/frame3DGeometry.ts'],
  ['shared', 'src/features/templates-core/utils/frameProjection.ts', ['ScreenCorners3D']],
  ['shared', 'src/features/device-3d/config.ts'],
  ['shared', 'src/features/templates-core/utils/tvFrame.ts'],
  ['shared', 'src/features/templates-core/utils/handheldFrames.ts'],
  ['shared', 'src/features/templates-core/utils/handheldFinishes.ts'],
  ['shared', 'src/features/templates-core/utils/socialProof.ts', ['SOCIAL_PROOF_PRESETS', 'SOCIAL_PROOF_ACCENT', 'SocialProofDesignOptions']],
  ['shared', 'src/features/shared-editor/lib/assets/annotations.ts', ['ANNOTATION_CATEGORIES', 'annotationPath']],
  ['shared', 'src/features/shared-editor/lib/assets/curatedElements.ts', ['CURATED_ELEMENT_CATEGORIES', 'curatedElementPath']],
  ['shared', 'src/features/shared-editor/lib/assets/storeBadges.ts'],
  ...['phone', 'tablet', 'desktop', 'watch'].map(kind => ['shared', `src/features/templates-core/utils/${kind}Registry.ts`]),
];
const documents = [];
for (const [group, path, only] of sources) {
  const source = await readFile(resolve(dashboard, path), 'utf8');
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const declarations = {};
  for (const node of ast.statements) {
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isEnumDeclaration(node) || (ts.isFunctionDeclaration(node) && node.name)) {
      declarations[node.name.text] = node.getFullText(ast).trim();
    } else if (ts.isVariableStatement(node)) {
      for (const declaration of node.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name)) declarations[declaration.name.text] = node.getFullText(ast).trim();
      }
    }
  }
  if (only) {
    for (const name of only) if (!(name in declarations)) throw new Error(`Missing ${path}:${name}`);
    for (const name of Object.keys(declarations)) if (!only.includes(name)) delete declarations[name];
  }
  documents.push({ group, path, sha256: createHash('sha256').update(JSON.stringify(declarations)).digest('hex'), declarations });
}
const output = JSON.stringify({ formatVersion: 1, documents }, null, 2) + '\n';
const destination = resolve(root, 'src/resources/editor-contracts.generated.json');
if (process.argv.includes('--check')) {
  const current = await readFile(destination, 'utf8');
  if (current !== output) {
    const existing = new Map(JSON.parse(current).documents.map(doc => [doc.path, doc]));
    for (const doc of documents) {
      if (JSON.stringify(existing.get(doc.path)) !== JSON.stringify(doc)) console.error(doc.path);
      existing.delete(doc.path);
    }
    for (const removed of existing.keys()) console.error(removed);
    throw new Error('Editor reference is stale. Run npm run sync:editor-reference with the release dashboard checkout.');
  }
  console.log(`Editor reference matches ${documents.length} dashboard sources.`);
} else {
  await writeFile(destination, output);
  console.log(`Generated ${documents.length} editor reference sources.`);
}
