import { DEVICE_FRAME_GUIDANCE } from "./device-frames.js";
import { currentToolNames } from '../tool-names.js';
import generatedContracts from './editor-contracts.generated.json' with { type: 'json' };

interface ContractDocument {
  group: string;
  path: string;
  sha256: string;
  declarations: Record<string, string>;
}
// EXTERNAL(typescript): Inferred JSON module type exceeds TypeScript declaration emit complexity limits.
const { documents: generatedDocuments } = generatedContracts as unknown as { documents: ContractDocument[] };
const contracts = {
  documents: generatedDocuments.map(doc => ({
    ...doc,
    declarations: Object.fromEntries(
      Object.entries(doc.declarations).map(([name, definition]) => [name, currentToolNames(definition)]),
    ),
  })),
};

export const EDITOR_FEATURES = ['screenshots', 'socialGraphics', 'promoVideo'] as const;
export type EditorFeature = typeof EDITOR_FEATURES[number];
const groups: Record<EditorFeature, string[]> = {
  screenshots: ['layout', 'transforms', 'shared'],
  socialGraphics: ['layout', 'graphics', 'shared'],
  promoVideo: ['promoVideo', 'shared', 'layout'],
};
const roots: Record<EditorFeature, string[]> = {
  screenshots: ['Layout', 'Screen', 'layoutSchema', 'transformOperationSchema'],
  socialGraphics: ['Layout', 'Screen', 'SOCIAL_FORMATS', 'SocialFormatDefinition', 'SavedSocialGraphic'],
  promoVideo: ['VideoConfigSchema', 'BaseScenePropsSchema', 'SceneSchema', 'VideoThemeSchema'],
};

const workflow: Record<EditorFeature, string[]> = {
  screenshots: [
    DEVICE_FRAME_GUIDANCE,
    'Work in a private session: open_design loads the exact variant and language, edit_design applies up to 100 operations and returns a JPEG of the changed screens, save_design commits the approved revision. Nothing is saved before that. A new design starts from an empty variant (blank canvas) or from source: a layout, a dashboard template or gallery composition ({composition: {templateId, sources}}), or another draft. compose_screenshot_layout with {} lists templates and gallery directions.',
    'Look at every returned image. preview_design renders one revision, selected screens or up to three drafts side by side, and zoom enlarges a band for small text and edges. fork starts an alternative, history steps back and forward, and editing an older revision branches from it. preview_screenshot_set renders a saved variant.',
    'inspect_design returns ids, positions and styles (summary), complete elements (nodes) or the full Layout (document). update_node, update_screen and update_layout reach every field in this reference through plain values or dot paths such as model3D.rotationY or backgroundGradient.colors.0. null removes a field. device opens the tablet or desktop design and format one phone size, which follows the main design until it is saved on its own.',
    'Positions and widths use authored canvas coordinates (canvasWidth/canvasHeight), NOT percentages, and are per screen: every screen has its own 0..canvasWidth x 0..canvasHeight space. Text, pills, ratings, blobs and logos are placed by their top-left corner; a text position.x is the LEFT edge of its box (width wide; align positions lines inside it). Screenshots, illustrations, magnifiers, badges and emojis are placed by their CENTRE. ScreenshotNode.scale is the device size factor (also for model3D; model3D.scale is legacy) and a 3D phone fills a phone screen at scale 3. ScreenshotNode.rotation and tiltAngle use degrees; model3D.rotationX/Y/Z use radians. Layout opacity uses 0–100, unlike promo video opacity 0–1.',
    'zIndex is ONE stacking order per screen shared by all node types; use set_z_order with front, back, forward or backward.',
    'Screenshot images: path is the image for both platforms; iosPath/androidPath are per-platform overrides recorded only when the user replaced an image for one platform, and they win over path. replace_capture swaps the image and keeps device, crop and pose; pass platform to change only one. Select a model and finish from applaunchflow://devices. Signed asset fields: screenshot path, illustration/logo path, backgroundImage.storagePath, panoramaBackground.storagePath (relative imageUrl/url values are moved there on save).',
    'contentOrientation {version:1, initialTilt, fit} keeps screen content upright when a device is turned: the content counter-rotates by the quarter turns between tiltAngle and initialTilt, and with fit "auto" a stretch fit renders as contain across an odd quarter turn ("manual" keeps fitMode). Without it the content turns with the device (legacy layouts). When you turn a device by 90°, set contentOrientation {version:1, initialTilt:<previous tiltAngle>, fit:"auto"} together with the new tiltAngle, as the editor does; keep an existing one unchanged. Layout.phoneFormatImagesOnly (format_layouts only) means that phone size keeps its own screenshot choices but derives its design from the main layout; a format layout without it is a fully independent design. A custom phone-format layout whose template differs from the main layout is ignored and the format follows main again.',
    'Theme: update_layout with themeColors {role: hex} recolors linked elements and re-derives panel/tile roles like the editor; themePaletteMode v1/v2 switches generated palettes. replace_color swaps one hex everywhere. Fonts must be exact families from list_media kind fonts.',
    'All node families are editable: screenshots, texts, pills, badges, blobs, ratings (SocialProofPresentation stars, score, laurel-rating, laurel-award, testimonial, review-card, review-spotlight, review-editorial or milestone, plus accentColor), logos, illustrations (182 vector annotations via annotationId, 31 curated elements via curatedElementId, flipX/flipY, artworkEffects), magnifiers (including standalone flat UI spotlights via detachedSource + presentation:"flat" + connector + fadeBottom), emojis and headers. Text supports letterSpacing (-5..15) and textStroke; screenshots support cleanStatusBar (boolean or "hidden"), screenBorder {enabled, color, width, opacity, radius}, blur (0..30) and tvId:"tv-flat".',
    'Visual & Design Discovery: call editor_catalog with mode browse (3d_devices, handheld_devices, design_elements, curated_elements, social_proof, spotlights_and_effects, settings_and_backgrounds) and mode preview (14 labeled visual contact sheets or any individual handheld pose including -mirrored) to SEE options before picking IDs. Device rendering precedence: model3D > tvId > desktopId > watchId > tabletId > phoneId. Setting a calibrated handheld-* variant3D or tvId:"tv-flat" clears model3D and rescales automatically. 3D rotations are radians in XYZ order: negative rotationX pitches top backward (hero angle -0.25..-0.55), negative rotationY turns screen left, positive rotationY turns screen right; keep |rotationX|<=0.65 and |rotationY|<=0.60 for legibility.',
    'Device overflow extends into adjacent screens; it is not content fitting. fitMode stretch distorts, cover crops, contain fits. contentRotation rotates screen content independently; contentTransform pans/zooms inside the frame. model3D supersedes 2D phone/tablet/desktop/watch/TV frames. model3D.lidOpen sets still articulation 0..1 (MacBook lid openness sweet spot 0.84..0.91; iPhone Duo fold 0 folded cover / 1 unfolded inner display with rotationZ -1.5708).',
    'Change richContent marks/attrs for typography. Keep theme color references consistent or role-linked colors may replace literal colors. TextBoxContract and TextFitContract control template fitting; do not discard them to change copy. Panorama spans all screens by default or a subset via panoramaBackground.screenIds; per-screen backgrounds and ordinary gradients are different settings.',
  ],
  socialGraphics: [
    DEVICE_FRAME_GUIDANCE,
    'Open one format with open_design (kind graphics, format, variant, language), change it with edit_design and commit it with save_design. Other formats are untouched. Use the primary format (socialPrimaryFormat) unless the user requests another.',
    'Every social layout has EXACTLY ONE screen (screens[0]) and canvasWidth/canvasHeight equal to SOCIAL_FORMATS[format] (e.g. app_store_header 3840x1646, app_store_search 1920x1280). A format the variant never saved opens derived from the primary format the way the editor does, and becomes stored when you save it. source "blank" starts it empty instead.',
    'Social graphics use the SAME Layout/Screen/node contracts as screenshots, including overflow, model3D/lidOpen, content rotation/crop, rich text, layer groups, shadows, color references and panorama. Coordinates are canvas units, not percentages. Do not resize one format by replacing canvasWidth/Height; derive it instead.',
    'Other formats: sync_design with action sync_graphics_formats is the editor\'s "Sync to all formats". It rebuilds the target formats (default all others) from syncFrom with each template\'s per-format composition and replaces their layouts; confirm before overwriting customized formats.',
    'Variant settings: sync_design with action update_graphics_settings sets socialTemplateId and socialPrimaryFormat (default format, all languages). Its platform ios|android re-skins every format and language (device frames/3D models, a lone App Store/Google Play badge; layouts showing both badges keep both) and switches a single-platform project\'s platform.',
    'Languages: translate_content with target graphics creates or replaces AI translations of every saved format per target language; list_translations with target graphics lists sourceLanguage and availableLanguages. Open a language with open_design to refine it.',
    'Visual review and rendering: edit_design and preview_design return JPEGs of the draft. render_graphics mode export returns native-size downloadable files and a ZIP (export allowance). SocialFormatDefinition.opaqueExport is "png" | "jpeg" (not boolean): "png" = PNG without alpha only (app_store_header is PNG-only, never JPEG); "jpeg" = opaque JPEG (play_store_feature, app_store_search). nativeExportOnly formats export at exactly their size; maxFileSizeKb ceilings are met by JPEG compression. These are export rules, not layout fields.',
  ],
  promoVideo: [
    'Use create_device_video to save a 3D device demo with up to ten project screenshots and recordings. list_media with kind recordings discovers clips and their playback duration. The new variant and migrated mockups use the same VideoConfig and preview/export tools as AI videos.',
    'Open the video with open_design (kind video), change it with edit_design (update_scene, add_scene, delete_scene, reorder_scenes, update_theme, update_video) and commit it with save_design. update_video sets video-level fields such as audio or previewFormat. Changes merge into the existing scene, so send only what changes. Fields the renderer does not know are reported as warnings.',
    'save_design validates against the renderer schema the editor loads with (VideoConfigSchema) and rejects listing every failing field path; nothing is saved then. It fills only defaults the editor itself writes when they are absent and never invents copy, screenshot indexes or layouts. It also rejects every scene hidden, unknown transition types and unknown fonts.',
    'Transition naming: transition.type is one of none, cross-fade, slide-left, slide-right, wipe-left, wipe-right, push-up, push-down, zoom (TRANSITION_OPTIONS in lib/transitions.ts); transition.duration is in FRAMES at 30 fps (default 15 = 0.5 s) and overlaps the next scene. Horizontal names describe how the content moves ("slide-left" pushes the next scene in from the right). Configs carry `transitionNaming: "content-motion"`. Keep the marker.',
    'Scene types are hook, feature, text-only, closeup, multi-phone, and cta. The editor labels text-free feature scenes as device scenes; migrated mockups can include multiple timed devices. Every scene supports label, duration (1–15 s), hidden, animationSpeed, transition, choreography, kenBurns, illustrations, textOverlays and devices (added devices, max 12). Set video-wide background light with theme.ambient.',
    'theme: colors {primary, secondary, background, text, textSecondary}, optional backgroundGradient {type linear|radial, colors[≥2], direction 0–360}, ambient "none" | "subtle" | "rich" (soft colour light drifting behind every scene; null/absent = derived from legacy per-scene atmosphere), typography {fontFamily, titleSize, subtitleSize}. fontFamily must be one of PROMO_FONT_FAMILIES (lib/fontFamilies.ts: Poppins, Inter, Montserrat, Open Sans, Roboto, Lato, Playfair Display, Georgia, Merriweather, Lora, Times New Roman, Bebas Neue, Oswald, Space Grotesk, Nunito, Baloo 2, SF Pro Display), a Noto Sans JP/KR/SC/TC/Arabic family for CJK/Arabic copy, or one of the project\'s uploaded custom fonts; other names would silently fall back, so saves reject them.',
    'Feature scenes always render a real 3D device (the video-level deviceModelId chassis; content.devicePresentation is legacy and ignored). content.modelAnimation picks the motion: hero-launch, pivot-showcase, slow-rotate, drifting-tilt, float, glide-left, glide-right, tilt-in, the Duo fold and MacBook lid presets in PROMO_MOTION_IDS, or "custom". "custom" uses content.modelCustomMotion {label, description?, keyframes[≥2]}: keyframe time is normalized scene time 0–1, x/y are model-space scene units (≈ -3..3, 0 = centre), rotationX/Y/Z radians, scale ≈ 0.2–3 (1 = rest size), lidOpen 0–1 (laptops), easing linear|ease-in|ease-out|ease-in-out. modelFinish picks the chassis colour, modelLidOpen the laptop lid, disablePhoneOut keeps the device on screen at the end.',
    'Device carry: transition.carryDevice true on a feature scene hands its 3D device into the NEXT visible scene through the transition (one continuous turn instead of two entrances). It is only honoured when both scenes are visible 3D feature scenes with media, neither has illustrations, textOverlays or added devices, and the transition overlap is long enough; use a transition duration of at least 18 frames (0.6 s, the editor minimum). Otherwise it is ignored.',
    'text-only content: headline (required), subheadline, layout "centered" (default title card) or "statement" (headline as large as the frame allows), emphasis (a word or short phrase of the headline drawn in the accent colour), headlineStyle/subheadlineStyle.',
    'Positions/focus regions are percentages of the frame (0–100). Ordinary rotations are degrees; 3D presentation rotationX/Y/Z are radians. Screenshot indexes reference screenshotPaths in the returned config, not assumed upload order. Preserve positional arrays when adding/removing/reordering multi-phone slots: screenshotIndexes, videos, mediaRotations, deviceModels, devicePresentations, frameVariants, phonePositions, phoneScales and phoneRotations. Multi-phone supports 1–6 slots; keep layoutDeviceCount unchanged when appending a device.',
    'Videos work in feature, closeup, multi-phone and added devices. SceneVideo stores storagePath, source duration and trim metadata. mediaRotation/mediaRotations rotates screen content, not the chassis. Illustrations take storagePath (url is re-signed on load). Never invent signed URLs or media paths; reuse existing owned media or upload first. For added devices always set deviceModelId and presentation.finish/rotationX/Y/Z/lidOpen for a 3D device. Preserve legacy overlays on unrelated edits.',
    'Video-level controls: previewFormat (category:size, the default render/export format), deviceModelId (changing it re-derives phoneId on save), screenshotPaths, audio (uploaded track) and audioDesign {musicId (bundled track, ignored when audio is set), musicVolume, musicStartTimeSeconds, effectsEnabled, effectsVolume}. Changing musicId on save restarts the track at 0 s; scene timings are NOT re-cut to the new beat (only generated candidates are beat-synced). Scene timings are kept as saved; hidden scenes add no time.',
    'For a read-only motion proposal use review_promo_video with mode plan_motion. Version 3 adds scene.motion by layer (titleStyle, phonePosition, camera, background etc) and .motion directly on extra devices, drawings, text overlays and illustrations. Tracks use ordered scene-local frame/value keys at 30fps with optional easing or [x1,y1,x2,y2]. Preserve keys when changing speed, intensity, adjustments or formats. audioClips use absolute startFrame and lengthFrames. Use review_promo_video with strip scenes or transition for on-device preview. For either video tool, immediately call view_review_snapshot with the returned review object. It waits for the client-rendered PNG. Only assess the frames received. Keep recommendations separate from authorized edits.',
    'Fallback: preview_promo_video renders a PNG of a saved frame (sceneIndex + at, or frame) server-side. export_promo_video renders MP4/WebM server-side (strictly under 30 s; appStore/ipad/social/creative sizes; Pro + API export allowance) and inspect_jobs with kind promo_export returns the download URL. translate_content with target video creates or re-translates language versions; open one by its language.',
  ],
};

export function getEditorReference(feature: EditorFeature, symbol?: string | string[]) {
  const documents = contracts.documents.filter(doc => groups[feature].includes(doc.group));
  const wanted = symbol === undefined ? undefined : [...new Set(Array.isArray(symbol) ? symbol : [symbol])];
  const sections = documents.flatMap(doc => Object.entries(doc.declarations)
    .filter(([name]) => !wanted || wanted.includes(name))
    .map(([name, definition]) => ({ name, source: doc.path, definition })));
  const unknown = wanted?.filter(name => !sections.some(section => section.name === name)) ?? [];
  if (unknown.length) throw new Error(`Unknown ${feature} configuration symbol${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')}. Read the index without a symbol first.`);
  return {
    feature,
    roots: roots[feature],
    instructions: [
      'This is a reference, not a model or an instruction to change user data. Output JSON values to edit tools, never TypeScript or Zod expressions.',
      'Read the actual target before editing; preserve unknown fields and scope to the requested variant/device/format/language. Ask a follow-up if the target or change is ambiguous. Do not delete, regenerate, publish or export without authorization.',
      'Use this index to retrieve every relevant symbol, including nested types and schemas. Types enumerate renderable fields; Zod declarations document API validation/defaults/bounds. Imported enums are included in the index. Optional means omittable; nullable means null accepted; passthrough preserves fields but does not make unknown fields functional.',
      'Judge legibility, overlap and composition from a rendered preview. A schema-valid object is not proof of visual quality. Report any unverified rendering honestly.',
      ...workflow[feature],
    ],
    ...(wanted ? { sections } : {
      symbols: documents.map(doc => ({ source: doc.path, sha256: doc.sha256, names: Object.keys(doc.declarations) })),
      next: 'Call get_editing_reference again with feature and a symbol from this index for its complete definition. Retrieve the root and every nested type relevant to the edit.',
    }),
  };
}

export function getEditorDefinitions(feature: EditorFeature, names: string[]) {
  const reference = getEditorReference(feature, names);
  const sections = 'sections' in reference ? reference.sections : [];
  return { feature, sections: sections.map(({ name, definition }) => ({ name, definition })) };
}

export function getFullEditorReference(feature: EditorFeature) {
  return { ...getEditorReference(feature), contracts: contracts.documents.filter(doc => groups[feature].includes(doc.group)) };
}
