# Screenshot edit recipes

Open the exact variant and language with `open_design`. Each recipe is one or more `edit_design` operations. Take ids from the returned outline and look at the image after every step.

## Bind an uploaded capture into an existing frame

Find the path with `list_media` kind source_screenshots and check it with `view_screenshot` if the content is unclear. Use `replace_capture` with the screen, the device's `nodeId` and the path. Leave out `platform` when both stores should show it, because that clears separate iOS and Android images. Do not add a second frame because the existing one was empty.

## Change a headline or emphasize a phrase

`set_headline` keeps the type style of a stacked title and accepts one line per node. `style_text` with the matched phrase colors or resizes just those words. Check line breaks in the image and in the longest translation. Keep claims true to the product.

## Recolor a design

`update_layout` with `themeColors` changes every element linked to a role. `replace_color` swaps one literal color, in selected screens or everywhere. `apply_style` restyles one element type. If a color does not change, look for a `colorRefs` link with `inspect_design` detail nodes.

## Add illustration, logo, background or decoration

`add_node` accepts text, screenshot, illustration, logo, pill, badge, blob, rating, emoji, magnifier and header. A full-bleed picture belongs in `backgroundImage` or `panoramaBackground`, a movable subject in an illustration node. A header node is a background block shared by all screens. It is neither the headline nor the App Store header format. Keep decoration behind or beside the real UI.

## Add a screen

`add_node` with `nodeType` screen adds a whole screen, and its `node` can already contain texts, screenshots and artwork. `duplicate` copies an existing screen as a starting point. Render the neighbors as well when artwork crosses the edge.

## Change a device

Pick a model and finish from `editor_catalog`. `update_node` with `model3D` turns or replaces it. `scale` on the screenshot node controls the size and `fit_device` places it in a target area. A capture for another device family needs its own source image.

## Design one phone format separately

Open it with its `format`. The first time it is derived from the main design. After saving it is independent and no longer follows later changes. `sync_design` action reset_format makes it follow the main design again and drops its own images and fonts, so use it only when asked.

## Assign locale images

`translate_content` creates missing languages. Images are separate: preview `sync_design` action apply_locale_screenshots with `preview` true, check the assignment for each language and then apply it. For one frame in one language, open that language and use `replace_capture`.

`sync_design` action sync_layout copies the source design to all other languages and replaces design changes made in a language. Translating again does the same.
