# Custom store screenshots

<!-- hosted-flow -->
Defaults for a first version unless the brief says otherwise. Set layout.themeColors to the app's own brand colors before styling. Give screens a plain or softly graded background and run one quiet shape through the whole set as a single illustration with edit_design extend_across_screens and screens. Never cut that shape into pieces or draw it into each background. Keep every drawing, logo, review card and mascot as its own movable element, never baked into a background or a grouped picture. Mix front, angled and hand-held devices. Hands continue onto the next screen (overflow is on by default). Lift two to four real UI details with centered magnifiers (measure_design kind suggest_magnifier returns crop and position). Vary the headline position. Make artwork of your own: a drawing that belongs to this app gives a set its character, for example a mascot, a 3D object, a prop from the app's world, a scene cut-out or a sticker. Use the image tool of your host if it has one, such as image generation in Codex, otherwise generate_illustration. Draw one subject per file on a transparent background in the brand colors, look at it, and pass the first good one as the reference for the next so all share one style. Image tools also suit textures, photos and edits of existing art. They make layers only, never screens, interface, text, reviews or logos. Real proof belongs in the first version. For a published app call find_social_proof before planning, then search the web for press and partners. On an App Store set put a strong rating with its count and country on screen 1. Give one early screen two short real quotes with names and, if there are any, publisher or partner logos, beside the app or a benefit. Build it from rating elements with cardColor and one illustration per logo, never as a picture of a card. Logos keep their own colors, so give them a surface on which every one is readable. Without good proof leave it out. On Google Play leave ratings, reviews and awards out. The gap between screens is intended, so leave screenshotGap on. Six to eight screens usually tell the story. Check get_capabilities. Use a hand to show grip, scale or a gesture. Preview both sides of seams. Use measure_design kind suggest_magnifier with previewMeasurement or projectedCapture. Center linked magnifiers on the projected crop, allow overflow and check both sides of seams with presentation perspective, rotation 0 and the device screenshotId. Independent content uses a distinct detachedSource.id and full sourceRegion. Link colorRefs.gradient0/gradient1, defaultColorRef, mark colorRef and colorRefs.borderColor. Report validation issues without auto-repair.
<!-- /hosted-flow -->

Use this route for an original composition, an illustrated set, a design based
on the examples, or a brief that gives you art direction. Use the
[screenshot guide](screenshots.md) for personalized template browsing, edits
to a saved variant and localization. A custom draft does not need a picker.

## Decide what the first three screens should prove

Infer the brief from the product. Read `get_editing_reference` for screenshots,
`list_media` kind source_screenshots and `view_screenshot`. Show real UI without private
data or unsupported claims. Connect panels through story, type, color and one
shape that runs through the set. Each must work alone.
For gallery examples use `compose_screenshot_layout` with {}, then the
matching direction for a brief. Adapt it freely.

## Art direction

Use available tools autonomously. Inspect captures, get_design_profile and infer missing choices. Separate brand and status colors. Save a new set as a new variant without asking again, ask before replacing saved work, and mark inferred choices as agent. Search screenshot inspiration by product use case and open two relevant sequences. For follow-ups, use `similarTo` with the catalog app ID and zero-based matched screen. Use `purpose` for peers, `design` for composition across categories or the balanced default for both. Inspect the images and check `reviewedDeviceExamples` before choosing a device treatment. Borrow principles and preserve only requested reference attributes.

Begin each concept from a blank canvas or from a different template, usually one of the search's `startingTemplates`, with `open_design` and a `composition` of `templateId` and ordered `sources`. Reshape the first three screens freely. Use only what fits: 3D iPhone, Pixel, Duo, iPad, MacBook, hand poses, Apple Watch, TV, ratings, laurels, quotes, store badges, magnifiers, vector and curated elements. `editor_catalog` shows them and lists their fields. `measure_design` calculates headline, device and magnifier placement.

Work in small visual rounds with `edit_design`: change, look, correct. Zoom into details, fork a second direction and compare drafts with `preview_design`. Run `review_design` on each for structural findings. Check actual pixels for readability, repetition, clipping, fingers and competing copies. When options are wanted, show two or three and recommend one. Otherwise finish the strongest as a complete set. Review the full set. Visual verification requires images.

Anchor artwork to the UI or headline. Remove stray stickers. Add each drawing, logo, card and mascot as its own illustration so it can be moved. For a band, path or skyline add one wide transparent illustration, or a built-in wave such as `ribbon-sweep`, and run it through the set with `extend_across_screens` and `screens`. It stays one element behind the devices. Leave the gap between screens on.

## Draw your own artwork

A drawing that belongs to the app gives a set its character, so plan at least one unless the brief wants a plain set: a mascot, a 3D object, a prop from the app's world, a scene cut-out, a sticker or a texture.

- Host image tool: use it when there is one, such as image generation in Codex. Ask for one subject on a transparent background, save the file and send it with `upload_asset`. On the hosted connector pass only the filename as source. The result is a one-time command that uploads the local file.
- `generate_illustration`: draws from a prompt with the project's plan allowance. The first call returns a job id, the next one the pictures and paths. Saved brand colors and artwork style are added for you.
- `get_project_artwork`: a pack of four matching pieces. Good as a quick start.

Name subject, pose, material, light and style in the prompt. Look at every picture before placing it and redraw weak ones: check hands, stray letters, cut edges and leftover backgrounds. Keep one style by passing the first good picture as reference. Place art where it supports the headline or the device, partly behind the device or across a seam. For a wide band use a vector such as `ribbon-sweep`, since a stretched picture turns soft.

## Research and design the proof

Do this before planning a set, without being asked. `find_social_proof` returns the current rating per country, reviews word for word and press or partner leads from the app's website. Then search the web for coverage and open every source you want to use.

- Rating: 4.5 or better with a meaningful count goes on screen 1, for example 4.8 with the label "131 US ratings". Use the market of each language. Trust the store when the website states other numbers.
- Reviews: pick two that name a concrete result. Quote the title or one short passage exactly, with the reviewer name. Use `review-editorial` or `review-card` with `cardColor`, a slight rotation at most, and check that the quote reads at store size.
- Logos: one official file per publisher or partner, uploaded as its own illustration without slogans, dosage or fine print. Never redraw a logo or have it generated. Place them in one row at equal visual height on a plain surface where each is readable in its own colors (a white pill or band behind dark logos on a dark screen), under a small line such as "As seen in" or "Works with".
- Partners count too: known devices, services or medication the app works with can be stronger proof than a small rating.
- Weak or missing proof: leave it out. Do not fill the space with sample text, awards or round numbers.
- App Store: Apple wants permission from quoted reviewers and no Editors' Choice or App of the Day. Google Play: no ratings, reviews, rankings or awards in screenshots.

Tell the user where each number, quote and logo comes from and which permissions are still open.

## Choose the dashboard target and source

- Call `compose_screenshot_layout` with `{}` to see the available templates,
  directions and formats. Check the exposed schema on older connectors.
- Set `platform` to `ios` or `android` and `device` to `phone`, `tablet`
  (including iPad) or `desktop`. Bind captures from the matching `mobile/`,
  `tablet/` or `desktop/` folder and platform. For an independent canvas
  use its `formatId`, such as `android-tablet-play` or `android-desktop-play`.
  Check the target preview separately. Phone brief dimensions are reference
  coordinates. Recheck copy, device crops and joins on wider canvases.
- For a dashboard template use `templateId` and ordered `sources`. Replace
  sample copy and verify the capture order before saving. For a gallery
  direction use `direction` and `panels`. Both also work directly as the
  `composition` in the `source` of `open_design`.
- The editable AppLaunchFlow design is the deliverable. The dashboard builds
  and renders it. Never compose or render screens with local HTML, a script or
  an image tool, even for finer control. `edit_design` sets every position,
  size, layer and pose. If previews run out, keep the draft, name the screens
  you could not check and share the editor link.

## Prepare individual layers

- Browse `list_media` kind illustrations with `source: "shared"`. Search, filter by
  category or style and page with limit and offset. Bind the returned
  `storagePath` as `{"sharedPath":"…"}`. For a project illustration pass its
  relative path. For vector elements choose an ID via `editor_catalog`
  mode browse and look at it with mode preview. Bind `{"annotationId":"sprig"}`
  or `{"curatedElementId":"person-phone","primaryColor":"#173f38"}` directly.
  No upload is needed. Omit optional slots that add clutter.
- For a custom subject, use the customer's artwork, your image tool or
  `generate_illustration`.
  Generate just the subject, with space for the intended crop. Keep UI, type,
  logos and device frames out of generated art. For a cutout, try “One
  botanical ink-and-wash study of a basil stem, entire silhouette visible,
  square, plain white background, no shadow or lettering.” For a circular
  mask, keep the subject inside the middle two thirds of the square.
- Inspect the asset and choose its role below. Hosted transfers use
  an authorized HTTPS source, base64 with a filename, or only the filename for
  a one-time upload command. Local paths require a local transport. Use the project path returned by the tool.
  Never pass a signed URL or invent a storage path. For a preview-only request
  without upload permission, use existing assets and built-in annotations.

Choose `upload_asset` fileType by role. Use illustration for every drawing and
for the shape through the set. Reserve background and panorama for photos and
textures without separate subjects. Set
`backgroundImage` on a screen with `update_screen` or `panoramaBackground` on
the layout with `update_layout`, with the returned path as `storagePath`. Check
screenIds, masking gradients, contrast and both sides of seams. Keep attribution.

## Choose the frame and detail

Choose model3D and finish from 3d_devices. Use zero rotations for front views.
Compare a hand with a clean device if fingers take space. Consider a linked
magnifier above the device to spotlight a feature even when already readable.
Measure the complete label and value on the capture for `measure_design` kind suggest_magnifier.
Compare with and without it for emphasis and clarity at store size. Check again after pose changes.

For multiple creative directions, follow the [editor guide](editor.md)
to review each contact sheet before choosing a layout.

## Build a draft

For a gardening app, try this draft with `compose_screenshot_layout`.
Use real asset paths and verified benefits. Set `direction` to `greenhouse`
and use `colors` to map #143e2b to the brand green #173f38.
Supply these entries in `panels` in story order.

- Panel 2 opens with today's schedule in `sources` and “Water on time” in `copy`.
- Panel 1 pairs “Fresh herbs” and “YOUR KITCHEN GARDEN” with a basil illustration
  in the `feature` field of `artwork`.
- Panel 3 pairs a growth capture with “See new leaves”. In `artwork`, set the
  `ruler` annotation ID (`annotationId`) to `sprig` and `primaryColor` to #173f38.

- `panel` numbers are one-based. Supply 1–10 panels in story order. Keep
  linked spreads together. Repeat or omit independent panels as needed.
  Use one source for each device or isolated UI detail in the brief.
- Each `copy` entry becomes a separate editable block. Use the roles in the
  brief to place the headline, labels and captions in order. Use `\n` for intentional line breaks. Follow suggested line lengths and
  preview the result. Shorten crowded copy first. For a small fit adjustment,
  use panel `titleScale` (0.7–1.15) and recheck. For a different title family,
  check `list_media` kind fonts and supply `titleFont`.
- When the brief calls for `focus`, measure the UI on the actual capture.
  Divide left and width by image width, top and height by image height.
  A 600 × 200 row at (100, 800) on a 1000 × 2000 capture gives
  `{"x":0.1,"y":0.4,"width":0.6,"height":0.1}`. Check for clipped controls.
- For finer placement open the composition with `open_design` and use
  `edit_design`. Every layer stays separate and editable. The
  [editor workflow](editor.md) lists the operations.

## Inspect, revise and save

1. Look at the image from each `edit_design` call. Check the first three as a
   strip, line wraps, contrast, clipping, device edges, adjacent seams and
   whether each claim matches the screen. Use `zoom` for small text.
2. Fix issues and look again until each panel is right, then check the full set
   with `preview_design`. For comparison or preview requests stop here. Report
   missing visual verification if rendering is unavailable.
3. A request to create a set includes saving it. Check variant capacity, create an
   empty variant with `manage_variant` action create and `contentType`
   screenshots, and open it with your draft's `sessionId` and `revision` as
   `source`. Leave existing variants intact.
4. Call `save_design` with the exact target. Phone, tablet and desktop designs
   and independent phone formats are saved one at a time and never overwrite
   each other. Keep missing device captures explicit.
5. Continue in the returned session for further changes and share the editor
   link. For requested exports check `get_plan_usage` and follow the screenshot
   guide's export limits. Never substitute preview images for store files.
