Check that the workflow's named tools are exposed by this host. If one is absent, use the matching AppLaunchFlow editor link and explain the specific step that needs the dashboard; don't claim the step completed.

# Build a coherent screenshot story

For a new set, resolve the project and inspect `list_source_screenshots`. Reuse the user's existing uploads; don't request another upload merely because this chat has none. Select images in story order: the main benefit first, then distinct supporting features. Preserve requested copy and avoid inventing app capabilities.

For a custom composition, an illustrated design or an adaptation of a gallery
example, follow [custom screenshots](custom-screenshots.md). Work from the
real captures and revise unsaved drafts before creating any variant.

For personalized template choices, call `prepare_screenshot_styles` with 3–7 selected project-relative paths and the supported creative inputs. Immediately call `browse_templates` with its returned generationId and catalogKey plus the requested deviceType to display the cached picker; do not ask an extra question between those steps. Then stop and let the user choose. Reopen with `browse_templates` and the same catalogKey, never another preparation just to view the choices. Don't turn browsing into a saved variant or ask the user to relay an ID. Picker confirmation creates the variant itself: resolve that result instead of applying it twice. Use `apply_screenshot_style` only when the user/API supplies an explicit catalog/template/palette choice. Device families require appropriate source uploads; a phone source is not a tablet capture.

# Edit an existing design

Follow the [editor workflow](editor.md) for catalog choices, scoped changes and focused previews. Use `preview_layout` with a full unsaved `layout` or a saved `variantId` for client-side previews.

Use `model3D` for new devices and frame changes. Choose a catalog model and finish, with all three rotations set to zero for a straight-on view. Phones can also use a calibrated `handheld-<id>` pose. Use `variant3D: "none"` for frameless UI. Keep existing Classic 2D frames on unrelated edits. Never add one by clearing `model3D`, using `flat`, or supplying a device ID alone.

Read `get_editing_reference(feature: "screenshots")`; fetch only symbols needed for the edit. Read `get_layout` for the exact variant and **explicit language** to obtain its receipt. Its response includes mobile/tablet/desktop layouts; it does not take a device selector.

For private revisions prefer `open_design`, `edit_design`, then `preview_design` with the original first. Use `transform_layout` only for authorized direct edits. Pass the same target and opaque receipt from the fresh read. Read again before a subsequent edit. Use `save_layout` for changes outside the operation vocabulary; preserve the complete untouched mobile and tablet layouts it requires, plus desktop where present. Don't reconstruct a whole design for a small change.

User screen numbers are usually one-based; tool screen indexes are zero-based. Inspect the screen/node ID before targeting. A target without a node ID or screen filter can affect every matching element.

Read [layout decisions](screenshots/layout-decisions.md) for coordinates, styling, media, 3D, screen additions and per-size edits.

# Localize without losing authored work

- `translate_layouts` creates translations from the source design. Check `list_translations` first when existing translations may contain edits. Re-running replaces their design from the source, retains localized images and reuses unchanged translated text; it can remove manual per-language design adjustments.
- `sync_layout` copies design to non-source translations while keeping their text/images. It affects all non-source translations; use only when that matches the request.
- `apply_locale_screenshots` assigns locale images to frames. Use explicit paths or locale folders; folder names alone do not define locale. Request `preview:true` to inspect document-order assignments, particularly screens with two devices. If the host's input schema advertises frameAssignments, copy each preview's variantId, language and layoutHash into frameAssignments and its frameAssignments map into frames. Keep the same source/device/platform/language scope. Set a frame to null to keep its current image. Customize paths only from the selected locale's sources. On a stale-layout conflict, preview again; never drop the hash to force a write. Older hosts without this input cannot apply exact guarded bulk mappings: use fresh scoped `transform_layout` frame edits instead, or the dashboard.
- Render the changed languages/sizes. Check longer copy and script-specific fonts rather than assuming translation preserves fit.

# Inspect and deliver

By default in widget hosts, `get_layout`, `transform_layout`, and `save_layout` render client-side in the preview widget and can supply a `snapshotId`. Call `view_review_snapshot` with that `snapshotId` to inspect actual PNG pixels (legibility, cropping, frame fill, background continuity, and overlap) at zero server render cost.

Inspect the `preview_screenshot_set` JPEG. If the gallery is hidden use `preview_layout`. Never invent image URLs. If unavailable without widgets, use `preview_layout` with `browserPreview:true` to inspect the private link in a browser. When neither client preview is available, share the editor link for a saved design and disclose that you could not inspect the image. Leave drafts unsaved.

For requested store files, check `get_plan_usage` first. If access or quota is insufficient, link the exact saved variant and tell the user to choose **Export** in the dashboard. Otherwise discover `list_export_formats`, call `render_screenshots` with explicit formats/languages and a stable idempotency key, then poll `get_release_render`. Use its succeeded manifest and exact download URL. If the plan or quota blocks a render, share `error.recovery.dashboardUrl` and stop.

After an uncertain export response, keep the same key. Failed/indeterminate jobs need diagnosis before a new export. Do not call the package export just to inspect an edit.

See [edit recipes](screenshots/edit-recipes.md) for common requests and [the complete tool catalog](screenshots/tool-catalog.md) for supported inputs.
