# Preview drafts and edit saved designs

## Choose the right starting point

- Resolve the project, variant and language from actual tool results. The project ID is called `generationId` on design tools. Keep the explicit variant for saved designs. Omit variant IDs for unsaved drafts. Check the live schemas, especially on older hosts.
- For style exploration, follow the screenshot or graphics picker guide. Open the existing variant when the user asks for changes. A picker selection already creates a variant.
- For a requested custom screenshot set, preview the real captures first. When the user wants to save a new design, create an empty screenshots variant via `create_variant` if needed. Check capacity first. Author complete phone and tablet layouts using `get_editing_reference` and initialize with `save_layout`. Keep missing device captures explicit. Leave the active variant alone unless switching was requested. The first variant becomes active automatically.
- For an existing design, read the current state before proposing changes. Call `get_editing_reference` with feature `screenshots` or `socialGraphics` and fetch a specific `symbol` from its index when needed. Keep the real UI and its typography readable. Choose a single benefit for each slide and let the capture demonstrate it.

## Compare unsaved screenshot drafts

Prefer `preview_layout_local` in widget hosts. It validates the draft and fetches assets from the dashboard, then draws up to six screens on the client without spending a server preview. Use `preview_layout` for inline server images in hosts without widgets or for a requested high-resolution check.

Keep each candidate in memory. Start with a complete Layout from the editing reference or copy one device layout from `get_layout`. For example, copy `data.layout.mobile_layout` and change the headline on that copy. Do not send the translation wrapper.

1. Pass `projectId` and the full candidate as `layout`. Use project-relative asset paths. Omit `variantId` and `readReceipt`. Choose the matching `device` (phone, tablet or desktop), `platform` and `language` as needed.
2. Request the same zero-based `screens` for each option, up to six per local call or ten per server call. Keep neighboring screens in the document for panoramas and overlapping artwork. Omit `displaySize` to preserve the draft canvas. Set it to review a store size. For server images only, use `maxEdge` up to 1600 for detailed inspection. Check `imageSizes` and `effectiveMaxEdge` for the delivered pixels. The canvas can be larger. A preview watermark is temporary and does not belong to the layout.
3. Inspect the local snapshot via `view_review_snapshot` or review the returned inline images. Compare readability, cropping, spacing and the feature each image demonstrates. Revise the draft and preview the changed screens again. Keep the preferred layout locally because the preview returns no saved design or edit receipt.
4. Stop after showing the options for a comparison request. To apply a selected change to an existing design, read its latest state again and make a scoped edit. Never create a temporary variant just to preview.

## Inspect options before choosing IDs

Use `browse_editor_catalog` with a section. For long lists keep the same filters and send the returned `nextOffset` as `offset` until null. Inspect a relevant visual sheet via `preview_editor_catalog`, for example `{"sheet":"devices-3d-poses"}`. Use exact IDs and compatible finishes from the returned catalog.

| Intent | Approach |
| --- | --- |
| Straight-on device | Select a matching model in `3d_devices`. For example, use `{"model3D":{"modelId":"iphone-17-pro","finish":"black","rotationX":0,"rotationY":0,"rotationZ":0}}` on an iPhone screenshot. Use the node's scale and center position. |
| Angled device | Start from a pose recipe. XYZ angles use radians. A small negative X tilts the top back. Positive Y turns right. Keep UI readable and check edge cropping. Node rotation and tilt use degrees. |
| Handheld | Filter `handheld_devices` by family, lighting (`appearance`) and orientation. Preview one exact `handheldVariant`, including its `-mirrored` suffix if needed. Apply the returned `variant3D` and compatible `phoneId`. A transform clears the 3D model and adjusts scale for a calibrated grip. |
| Frameless | Set `variant3D` to `none` and remove an overriding model. Watch and TV use their dedicated frames. Preserve existing Classic 2D frames during unrelated edits. Never introduce Classic 2D by clearing a model or using a bare device ID. |
| Highlight UI | Inspect `spotlights_and_effects` for a magnifier or a flat detached UI detail. Use `cleanStatusBar`, `screenBorder` or blur only when needed. A flat spotlight is independent of the device frame. |
| Artwork and proof | Use `design_elements` for illustration `annotationId` and `curated_elements` for `curatedElementId`. Use `social_proof` on rating nodes only with verified claims, quotes or scores. Never copy example claims. |
| Theme | Check `settings_and_backgrounds`. Use layout `themeColors` for linked roles. Preserve color references and text fit rules. Discover exact families via `list_fonts`. |

## Make the smallest complete edit

1. Call `get_layout` with `generationId`, `variantId` and explicit `language`. Inspect `data.layout`. For screen seven on tablet, add `"previewLayout":"tablet","previewScreens":[6]`. This focuses the widget and leaves the editable document complete. Preview scope never restricts a write.
2. Resolve actual screen IDs and node IDs. Tool indices start at zero. Pass the same target and returned `readReceipt` to `transform_layout`. Set `layouts` explicitly for tablet or desktop. For a single size use `formatId` alone in place of `layouts`. Re-read before each subsequent write.
3. Put screen scope inside the operation's `target`. Without a node ID every matching node in scope can change. This example edits just one text run after confirming its path and IDs in the read.

```json
{
  "type": "update_node",
  "target": {"nodeType":"text","selector":"screenId:cover","nodeId":"headline"},
  "changes": {"richContent.content.0.content.0.text":"Breathe at your pace"}
}
```

- For a local color swap use `replace_color` with `target: {"nodeType":"screen","screens":[6]}` and `changes: {"find":"#171717","replace":"#27214A"}`. For an entire design, explicitly select all screens.
- To reorder slides use `reorder`, `target: {"nodeType":"screen"}` and `changes.order` containing the complete list of screen IDs in reading order. To reorder layers, target their collection within one screen and supply node IDs back to front. Use `bring_to_front` to cross node families.
- Add a screen and its nodes as ordered operations in one batch, targeting the new ID with `screenId:<id>`. Use project-relative asset paths. Replacing a screenshot path clears both platform overrides unless the operation specifies `platform`.
- For a full screenshot save, map `mobile_layout` and `tablet_layout` to required `mobileLayout` and `tabletLayout`. Preserve IDs and untouched properties. Omit `desktopLayout` and `formatLayouts` to retain them. Explicit null clears desktop and an empty format map resets every override. `save_layout` takes no receipt.
- For graphics, read `get_graphics_format` for each relevant format and language. Use `transform_graphics` with explicit formats for scoped edits. A direct `save_graphics_format` needs the matching receipt and one complete screen at that format's canvas dimensions. With `syncFrom`, list unique destination IDs in `formats` and exclude the source. Omit `formats` only when the user intends to replace every other design.

## Inspect the result

For a saved design, request `get_layout` with the project’s `generationId`, `variantId`, `language` and `previewOnly:true`. For example, add `"previewLayout":"android-play-high","previewScreens":[0,1]` to inspect the first two Google Play screens. This mode returns no edit receipt. If the chat lost the preview, choose **Refresh preview** or repeat the read once. Never replay an edit to refresh assets. Check approximate typography in the dashboard if a font is missing. Respect `error.recovery.retryAt` on a daily server limit. Do not retry in a loop.

Review the actual rendering before claiming a visual check. When a compatible widget supplies a snapshot ID, use `view_review_snapshot`. Inspect up to six distinct positions per `get_layout` request and use `previewLayout` for a saved size override. If no snapshot arrives and the server allowance is available, use `preview_screenshots` for changed screens or `render_graphics` in preview mode. Never spend an export to check a draft.

Check the story at thumbnail size and inspect the result for clipped copy, unintended overlaps, frame choice, image assignments and platform overrides. Correct the saved design and recheck. Return the actual editor link and identify any sizes or locales left unverified. Label any separate local concept clearly.
