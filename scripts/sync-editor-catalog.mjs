import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dashboard = resolve(process.env.APPLAUNCHFLOW_DASHBOARD_PATH || resolve(root, '../applaunchflow'));

const HANDHELD_FINISHES_BY_FAMILY = {
  iphone: ['silver', 'black', 'glacier', 'burgundy', 'cosmic-orange', 'deep-blue'],
  android: ['pixel-obsidian', 'pixel-fog', 'pixel-olive', 'pixel-canyon', 'pixel-porcelain', 'pixel-moonstone'],
  duo: ['duo-night-sky', 'duo-star-white'],
};

const POSE_DESCRIPTIONS = {
  1: 'Classic single-hand grip entering from bottom-right with screen leaning left.',
  3: 'Dead-straight upright single-hand grip with maximum UI readability.',
  4: 'Two-handed interactive pose: left hand holds phone leaning left while right index finger taps the lower screen.',
  7: 'Two-handed centered upright pose: left hand holds phone straight while right index finger taps the screen.',
  8: 'Single-hand grip leaning right.',
  11: 'Moderate tilted grip used in lifestyle/editorial templates.',
  12: 'Expressive palm hero grip leaning left (featured in Palm and Shout templates).',
  20: 'Subtle casual right lean.',
  21: 'Dramatic energetic left tilt (-22.7°).',
  25: 'Dynamic diagonal right tilt from bottom-left.',
  30: 'Clean angled grip (mirrored silhouette replaces legacy handheld).',
  34: 'Unique top-reaching/hanging grip: hand enters from TOP edge with screen positioned lower (ideal for top-anchored device + bottom headline).',
};

const DUO_POSE_DESCRIPTIONS = {
  4: 'Folded iPhone Duo in a single-hand grip from bottom-right, leaning left.',
  5: 'Folded iPhone Duo held straight-on in a single-hand grip from bottom-right with maximum UI readability.',
  8: 'Folded iPhone Duo in a single-hand grip from bottom-left, leaning left in perspective with the bottom edge visible.',
  9: 'Folded iPhone Duo held upright in a single-hand grip from bottom-right, turned to show the hinge edge on the left.',
  11: 'Folded iPhone Duo in a single-hand grip from bottom-right, leaning right in perspective.',
  15: 'Folded iPhone Duo in a single-hand grip from bottom-right, leaning slightly left with the hinge edge visible.',
  16: 'Unfolded iPhone Duo inner display, portrait, held upright in one hand from bottom-left.',
  17: 'Unfolded iPhone Duo inner display, portrait, held in one hand from bottom-right with a very slight right lean.',
  18: 'Unfolded iPhone Duo inner display, landscape, held level in both hands.',
};

function poseDescription({ family, poseNumber }) {
  const description = (family === 'duo' ? DUO_POSE_DESCRIPTIONS : POSE_DESCRIPTIONS)[poseNumber];
  if (!description) throw new Error(`Describe ${family} handheld pose ${poseNumber} in sync-editor-catalog.mjs.`);
  return description;
}

function computeTilt(frame) {
  const { topLeft, bottomLeft } = frame.screenCorners3D;
  const deg = (Math.atan2(topLeft.x - bottomLeft.x, bottomLeft.y - topLeft.y) * 180) / Math.PI;
  const rounded = Math.round(deg * 10) / 10;
  let orientation = 'upright';
  if (frame.poseNumber === 34) orientation = 'top-hanging';
  else if (rounded <= -2) orientation = 'lean-left';
  else if (rounded >= 2) orientation = 'lean-right';
  return { tiltDegrees: rounded, orientation };
}

const rawHandhelds = JSON.parse(
  await readFile(resolve(dashboard, 'src/features/templates-core/utils/handheldFrames.generated.json'), 'utf8'),
);

const handheldFrames = rawHandhelds
  .map((frame) => {
    const { tiltDegrees, orientation } = computeTilt(frame);
    return {
      id: frame.id,
      variant3D: `handheld-${frame.id}`,
      mirroredVariant3D: `handheld-${frame.id}-mirrored`,
      phoneId: frame.deviceId,
      family: frame.family,
      poseNumber: frame.poseNumber,
      appearance: frame.appearance,
      appearanceRank: frame.appearanceRank,
      orientation,
      tiltDegrees,
      width: frame.width,
      height: frame.height,
      description: poseDescription(frame),
      finishes: HANDHELD_FINISHES_BY_FAMILY[frame.family] ?? [],
      thumbnailPath: `/components/thumbnails/handheld/${frame.assetName}.webp`,
      mirroredThumbnailPath: `/components/thumbnails/handheld/mirrored/${frame.assetName}.webp`,
    };
  })
  .sort(
    (a, b) =>
      a.family.localeCompare(b.family) ||
      a.poseNumber - b.poseNumber ||
      a.appearance.localeCompare(b.appearance) ||
      a.appearanceRank - b.appearanceRank,
  );

const annotationsTs = await readFile(
  resolve(dashboard, 'src/features/shared-editor/lib/assets/annotations.generated.ts'),
  'utf8',
);
const elementsMatch = annotationsTs.match(/export const DESIGN_ELEMENTS = (\[[\s\S]*\]) as const;/);
if (!elementsMatch) throw new Error('Could not parse DESIGN_ELEMENTS');
const rawAnnotations = Function(`return ${elementsMatch[1]}`)();
const designElements = rawAnnotations.map((el) => ({
  id: el.id,
  label: el.label,
  category: el.category,
  tags: [...el.tags],
  path: `/components/annotations/${el.id}.svg`,
}));

const curatedTs = await readFile(
  resolve(dashboard, 'src/features/shared-editor/lib/assets/curatedElements.ts'),
  'utf8',
);
const curatedElements = [];
const curatedRe = /id:\s*"([^"]+)",\s*label:\s*"([^"]+)",\s*category:\s*"([^"]+)",\s*keywords:\s*"([^"]+)"/g;
let m;
while ((m = curatedRe.exec(curatedTs))) {
  curatedElements.push({
    id: m[1],
    label: m[2],
    category: m[3],
    keywords: m[4],
    path: `/components/curated-elements/${m[1]}.svg`,
  });
}

const catalog = {
  formatVersion: 1,
  sheets: [
    {
      id: 'handheld-iphone-normal',
      section: 'handheld_devices',
      title: 'iPhone Handheld Poses — Normal Lighting (12 Poses)',
      path: '/catalog-sheets/handheld-iphone-normal.jpg',
    },
    {
      id: 'handheld-iphone-dim-light',
      section: 'handheld_devices',
      title: 'iPhone Handheld Poses — Dim Light (12 Poses)',
      path: '/catalog-sheets/handheld-iphone-dim-light.jpg',
    },
    {
      id: 'handheld-iphone-silhouette',
      section: 'handheld_devices',
      title: 'iPhone Handheld Poses — Silhouette (12 Poses)',
      path: '/catalog-sheets/handheld-iphone-silhouette.jpg',
    },
    {
      id: 'handheld-android-normal',
      section: 'handheld_devices',
      title: 'Android Pixel Handheld Poses — Normal Lighting (12 Poses)',
      path: '/catalog-sheets/handheld-android-normal.jpg',
    },
    {
      id: 'handheld-duo-all',
      section: 'handheld_devices',
      title: 'iPhone Duo Foldable Handheld Poses (9 Poses x 3 Lightings)',
      path: '/catalog-sheets/handheld-duo-all.jpg',
    },
    {
      id: 'devices-3d-poses',
      section: '3d_devices',
      title: '3D Devices, Pose Angles & Widescreen TV Reference',
      path: '/catalog-sheets/devices-3d-poses.jpg',
    },
    {
      id: 'elements-arrows',
      section: 'design_elements',
      title: 'Vector Design Elements — Arrows (58)',
      path: '/catalog-sheets/elements-arrows.jpg',
    },
    {
      id: 'elements-shapes',
      section: 'design_elements',
      title: 'Vector Design Elements — Shapes (32)',
      path: '/catalog-sheets/elements-shapes.jpg',
    },
    {
      id: 'elements-highlights',
      section: 'design_elements',
      title: 'Vector Design Elements — Highlights (25)',
      path: '/catalog-sheets/elements-highlights.jpg',
    },
    {
      id: 'elements-organic',
      section: 'design_elements',
      title: 'Vector Design Elements — Organic Shapes (20)',
      path: '/catalog-sheets/elements-organic.jpg',
    },
    {
      id: 'elements-waves',
      section: 'design_elements',
      title: 'Vector Design Elements — Waves & Ribbons (17)',
      path: '/catalog-sheets/elements-waves.jpg',
    },
    {
      id: 'elements-accents',
      section: 'design_elements',
      title: 'Vector Design Elements — Ornaments & Accents (16)',
      path: '/catalog-sheets/elements-accents.jpg',
    },
    {
      id: 'elements-curated',
      section: 'curated_elements',
      title: 'Curated Illustration Elements (31 Theme-Colorable SVGs)',
      path: '/catalog-sheets/elements-curated.jpg',
    },
    {
      id: 'social-proof-presentations',
      section: 'social_proof',
      title: 'Social Proof Presentations (6 Modes on RatingNode)',
      path: '/catalog-sheets/social-proof-presentations.jpg',
    },
  ],
  devices3d: {
    coordinateRules: {
      units: 'radians (-pi to +pi; 0 faces camera)',
      order: 'Three.js XYZ Euler',
      rotationX: 'Negative (-0.25 to -0.55) tilts top backward for classic hero angle; positive tilts forward.',
      rotationY: 'Negative (-0.25 to -0.55) turns screen left (great when placed on right side); positive turns screen right (great when placed on left side).',
      rotationZ: '3D in-plane roll (positive counter-clockwise). ScreenshotNode.tiltAngle applies an additional 2D degree spin on top (phones/tablets only).',
      legibilityBound: 'Keep |rotationX| <= 0.65 and |rotationY| <= 0.60 when screenshot UI text must stay readable.',
      precedence: 'model3D > tvId > desktopId > watchId > tabletId > phoneId. Use model3D even for a straight-on frame. transform_layout clears model3D when setting a calibrated handheld-* variant3D or tvId: "tv-flat".',
    },
    models: [
      {
        modelId: 'iphone-18-pro-max',
        label: 'iPhone 18 Pro Max',
        notes: 'Use iphone-18-pro-max for both finish families.',
        kind: 'phone',
        defaultScale: 1.6,
        defaultFinish: 'black',
        finishes: HANDHELD_FINISHES_BY_FAMILY.iphone,
        supportsCameraHole: true,
      },
      {
        modelId: 'google-pixel-10-pro',
        label: 'Pixel 11 Pro',
        kind: 'phone',
        defaultScale: 1.6,
        defaultFinish: 'pixel-obsidian',
        finishes: HANDHELD_FINISHES_BY_FAMILY.android,
        supportsCameraHole: true,
      },
      {
        modelId: 'iphone-duo',
        label: 'iPhone Duo',
        kind: 'phone',
        defaultScale: 1.15,
        defaultFinish: 'duo-night-sky',
        finishes: HANDHELD_FINISHES_BY_FAMILY.duo,
        articulation: 'lidOpen 0 (folded cover screen) to 1 (unfolded inner display). Portrait unfolded pose uses rotationZ: -1.5708.',
      },
      {
        modelId: 'ipad-pro',
        label: 'iPad Pro',
        kind: 'tablet',
        defaultScale: 1.2,
        defaultFinish: 'black',
        finishes: ['black'],
      },
      {
        modelId: 'macbook-pro-14',
        label: 'MacBook Pro 14"',
        kind: 'laptop',
        defaultScale: 0.8,
        defaultFinish: 'silver',
        finishes: ['silver', 'black'],
        articulation: 'lidOpen 0 (closed) to 1 (fully open). Best studio angle is lidOpen 0.84 to 0.91.',
      },
      {
        modelId: 'apple-watch',
        label: 'Apple Watch',
        kind: 'watch',
        defaultScale: 1.6,
        defaultFinish: 'black',
        finishes: ['black', 'silver'],
      },
      {
        modelId: 'apple-watch-ultra',
        label: 'Apple Watch Ultra',
        kind: 'watch',
        defaultScale: 1.6,
        defaultFinish: 'silver',
        finishes: ['silver'],
        notes: 'Silver case with orange band.',
      },
    ],
    presets: [
      { id: 'portrait', label: 'Portrait (iPhone Duo)', rotationX: 0, rotationY: 0, rotationZ: -1.5708, kinds: ['iphone-duo'] },
      { id: 'front', label: 'Front', rotationX: 0, rotationY: 0, rotationZ: 0, kinds: ['all'] },
      { id: 'turn-left', label: 'Turn Left', rotationX: -0.08, rotationY: -0.55, rotationZ: 0, kinds: ['all'] },
      { id: 'turn-right', label: 'Turn Right', rotationX: -0.08, rotationY: 0.55, rotationZ: 0, kinds: ['all'] },
      { id: 'hero-left', label: 'Hero Left', rotationX: -0.42, rotationY: -0.26, rotationZ: -0.24, kinds: ['phone', 'tablet'] },
      { id: 'hero-right', label: 'Hero Right', rotationX: -0.42, rotationY: 0.26, rotationZ: 0.24, kinds: ['phone', 'tablet'] },
    ],
    placementRecipes: [
      {
        name: 'Subtle Organic Front',
        rotation: [-0.04, 0.08, 0],
        placement: 'Phone canvas 1290x2796: center x=645, y=1800..1950, scale 1.5..1.65 below headline.',
      },
      {
        name: 'Hero Cover Pitch-Back',
        rotation: [-0.48, 0.30, 0.14],
        placement: 'Slide 0 hero cover: x=645, y=1850, scale 1.55..1.75 with bold headline at y=220..480.',
      },
      {
        name: 'Extreme Low-Angle Showcase',
        rotation: [-0.91, 0.14, 0.19],
        placement: 'Dramatic cover showcase for visual/iconographic screens rather than dense text.',
      },
      {
        name: 'Alternating Gallery Rhythm',
        rotation: [0, 0.30, 0.035],
        placement: 'Alternate yaw sign (+0.30 then -0.30) across adjacent screens for carousel momentum.',
      },
      {
        name: 'Opposing Pair',
        rotation: [-0.47, 0.29, 0.14],
        placement: 'Pair with [-0.47, -0.30, -0.14] across side-by-side screens or wide spreads.',
      },
      {
        name: 'Cross-Screen Overflow Bridge',
        rotation: [0, -0.32, -0.24],
        placement: 'Set overflow: true and place near x=1150..1350 on screen 0 to bridge onto screen 1 (set screenshotGap: false for seamless seam).',
      },
      {
        name: 'MacBook Pro Hero',
        rotation: [-0.18, -0.34, 0],
        lidOpen: 0.88,
        placement: 'Desktop canvas 2880x1800: scale 0.8..1.0; keep lidOpen between 0.80 and 0.92.',
      },
    ],
    tvFrame: {
      tvId: 'tv-flat',
      variants: ['flat', 'none'],
      dimensions: { width: 1944, height: 1142, screenWidth: 1920, screenHeight: 1080 },
      note: 'Set model3D: null and tvId: "tv-flat" (transform_layout clears conflicting frame IDs automatically).',
    },
  },
  handheldFrames,
  designElements,
  curatedElements,
  socialProof: {
    nodeType: 'rating',
    note: 'Use only substantiated claims, quotes and ratings. Examples are placeholders. Extend RatingNode via presentation (default "stars") and accentColor. Use "\\n" in label for 2-line award/quote/milestone copy.',
    presentations: [
      {
        id: 'stars',
        label: 'Star rating',
        example: { id: 'proof-1', presentation: 'stars', rating: 4.9, label: 'App Store rating', accentColor: '#F59E0B', labelColor: '#111827', size: 220, starsBelow: false, position: { x: 645, y: 240 }, zIndex: 10 },
      },
      {
        id: 'score',
        label: 'Rating score',
        example: { id: 'proof-2', presentation: 'score', rating: 4.9, label: 'App Store rating', accentColor: '#6366F1', labelColor: '#111827', size: 260, position: { x: 645, y: 240 }, zIndex: 10 },
      },
      {
        id: 'laurel-rating',
        label: 'Laurel rating',
        example: { id: 'proof-3', presentation: 'laurel-rating', rating: 4.9, label: 'App Store rating', accentColor: '#6366F1', labelColor: '#111827', size: 320, position: { x: 645, y: 240 }, zIndex: 10 },
      },
      {
        id: 'laurel-award',
        label: 'Laurel award',
        example: { id: 'proof-4', presentation: 'laurel-award', label: 'EDITORS\' CHOICE\nApp Store', accentColor: '#6366F1', labelColor: '#111827', size: 320, position: { x: 645, y: 240 }, zIndex: 10 },
      },
      {
        id: 'testimonial',
        label: 'Customer quote',
        example: { id: 'proof-5', presentation: 'testimonial', label: '“My new favorite app.”\n— Customer name', accentColor: '#6366F1', labelColor: '#111827', size: 320, position: { x: 645, y: 240 }, zIndex: 10 },
      },
      {
        id: 'milestone',
        label: 'Milestone',
        example: { id: 'proof-6', presentation: 'milestone', label: '100K+\nDownloads', accentColor: '#6366F1', labelColor: '#111827', size: 300, position: { x: 645, y: 240 }, zIndex: 10 },
      },
    ],
  },
  spotlightsAndEffects: {
    standaloneSpotlight: {
      nodeType: 'magnifier',
      description: 'Floating UI cutout without requiring a visible device on the screen. Requires presentation: "flat" and detachedSource.id === screenshotId.',
      fields: {
        presentation: '"perspective" | "flat"',
        spotlightWidth: 'number (px, up to 10000)',
        fadeBottom: 'number (0..100% bottom alpha fade)',
        connector: 'boolean (draws callout line + anchor dot to source region on device)',
        detachedSource: 'ScreenshotNode object (same id as screenshotId, holding path/iosPath/androidPath)',
      },
    },
    artworkEffects: {
      nodeType: 'illustration',
      fields: {
        mask: '"none" | "circle" | "rounded"',
        outlineWidth: '0..8 (% of min dimension)',
        outlineColor: 'hex string',
        frame: 'boolean (Polaroid-style white frame)',
        fadeBottom: '0..100 (% bottom alpha fade)',
        blur: '0..20',
        removeSolidBackground: 'boolean (corner flood-fill removal)',
        backgroundTolerance: '4..100 (default 28)',
      },
    },
    artisticText: {
      nodeType: 'text',
      fields: {
        letterSpacing: '-5..15 (% of fontSize)',
        textStroke: '{ color: "#...", width: 0..10 }',
        backgroundColor: 'optional highlight box fill + backgroundPaddingX/Y (0..200) + backgroundCornerRadius (0..200)',
      },
    },
    screenshotBlur: {
      nodeType: 'screenshot',
      field: 'blur: 0..30 (px)',
    },
    screenAppearance: {
      nodeType: 'screenshot',
      cleanStatusBar: 'true for clean, false for original, "hidden" to hide',
      screenBorder: '{ enabled: boolean, color: "#RRGGBB", width: 0..10, opacity: 0..100, radius: 0..50 }',
    },
    storeBadges: [
      { store: 'app_store', path: '/promovideo/Download_on_the_App_Store_Badge_US-UK_RGB_blk_092917.svg' },
      { store: 'google_play', path: '/promovideo/GetItOnGooglePlay_Badge_Web_color_English.svg' },
    ],
  },
  settingsAndBackgrounds: {
    layoutFields: [
      'backgroundColor',
      'backgroundGradient ({ type: "linear"|"radial", colors: [2..5 hex], direction: 0..360 })',
      'panoramaBackground ({ storagePath, fitMode: "cover"|"contain", verticalOffset: 0..100, blur: 0..20, screenIds?: string[] })',
      'themeColors ({ primary, secondary, accent, text, textSecondary } — auto-derives contrast-safe panel, onPanel, onAccent, tile, onTile)',
      'themePaletteMode ("v1" | "v2")',
      'orientation ("portrait" | "landscape")',
      'screenshotGap (boolean: true = 60px gap, false = 0px seamless overflow)',
      'phoneFormatImagesOnly (boolean)',
      'layerGroups',
    ],
    backgroundPriority: 'screen.backgroundImage > screen.backgroundGradient > layout.panoramaBackground > screen.backgroundColor > layout.backgroundGradient > layout.backgroundColor',
    customPhoneFormats: [
      'ios-6.5',
      'ios-6.3',
      'ios-6.1',
      'ios-duo-inner',
      'ios-duo-outer',
      'android-play-high',
      'android-tablet-play',
      'android-desktop-play',
    ],
    sharedAssetLibraries: {
      note: 'Use list_illustrations(source: "shared") for Undraw SVGs, 3D Icons (4 styles x 3 angles), Phosphor Icons (6 weights), and 2D Stickers. Use search_stock_photos / import_stock_photo for Pexels & Unsplash backgrounds. Use list_fonts for 16 built-in + 772 Google Fonts + custom uploaded fonts.',
    },
  },
};

const output = JSON.stringify(catalog, null, 2) + '\n';
const destination = resolve(root, 'src/resources/editor-catalog.generated.json');
if (process.argv.includes('--check')) {
  if (await readFile(destination, 'utf8') !== output) {
    throw new Error('Editor catalog is stale. Run npm run sync:editor-reference with the release dashboard checkout.');
  }
  console.log('Editor catalog matches dashboard sources.');
} else {
  await writeFile(destination, output);
  console.log(
    `Generated editor catalog: ${handheldFrames.length} handheld frames, ${designElements.length} vector elements, ${curatedElements.length} curated elements, ${catalog.sheets.length} contact sheets.`,
  );
}
