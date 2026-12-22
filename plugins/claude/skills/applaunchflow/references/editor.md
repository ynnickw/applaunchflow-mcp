# Edit designs visually

Every screenshot set, social graphic and video is edited the same way: open a private draft, change it, look at the returned image, refine, then save. A request for a new design includes saving it as a new variant. Ask before replacing saved work. Nothing changes in the project before `save_design`.

## Open a draft

Resolve the project, variant and language from actual tool results, then call `open_design` with the kind (`screenshots`, `graphics` or `video`). Graphics also need a `format`. For a single phone format such as `ios-6.5` or `android-play-high` pass that `format`. The result lists every screen and element with its id, position and style.

| Starting point | `source` |
| --- | --- |
| The saved design, or a blank canvas for an empty variant | Omit it |
| An empty canvas for a variant that already has a design | `"blank"` |
| A dashboard template or a gallery direction | A `composition` as accepted by `compose_screenshot_layout` |
| Your own layout | Only `screens` is needed. Canvas, platform, ids and defaults are filled in |
| Another draft, for example for a second language | Its `sessionId` and `revision` |

Create an empty variant with `manage_variant` action create when the person wants to keep the existing design. The first variant of a content type becomes active automatically.

## Edit and look

`edit_design` takes a list of operations and returns a JPEG of the changed screens. Batch related changes, look at the image, correct what is off and look again. Several small rounds give better designs than one large blind edit.

| Intent | Operation |
| --- | --- |
| Change a headline | `set_headline`, one line per `headlineNodeIds` entry or one phrase for an automatic split |
| Style a text or one phrase inside it | `style_text`, `fit_text` |
| Add an element or a whole screen | `add_node` with `nodeType` and `node`. Missing ids and defaults are filled in |
| Change any field | `update_node` with dot paths such as `model3D.rotationY`. null removes a field |
| Restyle every element of a type | `apply_style` |
| Arrange | `move_by`, `align`, `distribute`, `set_z_order`, `duplicate`, `delete_node`, `reorder_screens` |
| Swap the capture in a device | `replace_capture` |
| Fit or enlarge a device | `fit_device`, or `scale` through `update_node` |
| Continue an element on the next screens | `extend_across_screens`. Handheld devices and magnifiers do this by default |
| Run one band, path or skyline through the set | Add it once as an illustration, then `extend_across_screens` with `screens`. It stays one movable element behind the devices |
| Backgrounds, panorama, theme colors | `update_screen`, `update_layout`, `replace_color` |

Screens count from zero in tools and from one for people. Units are canvas pixels. Screenshots, illustrations, magnifiers, badges and emojis are placed by their center, other elements by their top-left corner. A 3D phone fills a phone screen at scale 3. `editor_catalog` with mode options lists every field of an element type with ranges, presets and a ready operation.

Read `warnings` in the result. They point out fields that have no effect, text that cannot be read or models that do not match the device. They never block an edit.

- **Look closer** with `zoom`, for example y 0 and height 900, to check small text, edges and overlaps.
- **Try an alternative** with `fork`, then compare up to three drafts with `preview_design` and `compare`.
- **Go back** with `history` undo or redo. Editing an older revision starts a branch, so nothing is lost.
- **Test without storing** with `dryRun`.
- **Read exact values** with `inspect_design`, detail nodes or document.

`review_design` checks a draft against the project's brand and lists repeated layouts, small or low-contrast headlines, missing or low-resolution captures and clipped magnifiers. Treat it as a second opinion. The image decides.

If a preview is pending, resume it with `preview_screenshot_set` and only `projectId` and `previewId`. If it fails, the draft is still there. Fix the reported asset and call `preview_design`. Never repeat an edit or save just to get an image.

## Choose devices, artwork and photography

Browse with `editor_catalog` mode browse and look at a sheet with mode preview, for example `devices-3d-poses`, before choosing ids. Follow `nextOffset` for long lists.

| Intent | Approach |
| --- | --- |
| Straight-on device | Any model from `3d_devices` with all three rotations at 0 |
| Angled device | Start from a pose recipe. `model3D` angles are radians, `rotation` and `tiltAngle` are degrees. Check edge cropping |
| Handheld | Filter `handheld_devices` by family, lighting and orientation. Preview the exact pose, including a `-mirrored` suffix. Add it with its `variant3D` |
| Frameless | `variant3D` none |
| Highlight a feature | A magnifier linked to the device through `screenshotId`. `measure_design` kind suggest_magnifier calculates crop and position |
| Artwork | Your image tool plus `upload_asset`, or `generate_illustration`, for subjects that belong to the app. `list_media` kind illustrations, `design_elements` or `curated_elements` from the catalog for simple shapes |
| Proof | `find_social_proof` for the real rating, reviews and mentions, then rating nodes. `cardColor` gives a review a solid card |
| Theme | `themeColors` on the layout for linked roles. Exact font families from `list_media` kind fonts |

Keep existing Classic 2D frames when editing something else. New devices use `model3D` or a handheld pose.

For photography use `search_stock_photos` with a concrete subject and light, `landscape` for a strip and `portrait` for one screen. Leave space for copy and keep faces away from seams. Import the chosen photo with `import_stock_photo`, keep the attribution and set the returned path as `backgroundImage` on a screen or `panoramaBackground` on the layout, with `storagePath` holding the path. A panorama is hidden by screens that have their own background image or gradient.

## Save

Show the image. Call `save_design` with the exact `target` from the draft, for a new variant without asking again and for saved work once the person approves. It replaces only that variant, language, and device or format. If the saved design changed in the meantime, the save is refused. Open the target again with your draft as `source`, check it and save.

Saving returns a new session, so editing can continue. Drafts expire after 24 hours. Return the editor link and name any sizes or languages you did not look at.

Videos follow the same steps with `update_scene`, `add_scene`, `delete_scene`, `reorder_scenes`, `update_theme` and `update_video`. Their stills need a saved config. See the [video guide](promo-video.md).

A read-only connection has no drafts. Use `list_variants`, `get_layout` and `preview_screenshot_set` there and reconnect to edit.
