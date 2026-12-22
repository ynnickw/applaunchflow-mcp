Check that the workflow's named tools are exposed by this host. If one is absent, use the matching AppLaunchFlow editor link and explain the specific step that needs the dashboard; don't claim the step completed.

# Build a coherent screenshot story

For a new set, resolve the project and inspect `list_media` kind source_screenshots. Reuse the user's existing uploads; don't request another upload merely because this chat has none. Select images in story order: the main benefit first, then distinct supporting features. Preserve requested copy and avoid inventing app capabilities.

For a custom composition, an illustrated design or an adaptation of a gallery
example, follow [custom screenshots](custom-screenshots.md). Work from the
real captures and revise unsaved drafts before creating any variant.

For personalized template choices, call `prepare_screenshot_styles` with 3–7 selected project-relative paths and the supported creative inputs. Immediately call `browse_templates` with its returned generationId and catalogKey plus the requested deviceType to display the cached picker; do not ask an extra question between those steps. Then stop and let the user choose. Reopen with `browse_templates` and the same catalogKey, never another preparation just to view the choices. Don't turn browsing into a saved variant or ask the user to relay an ID. Picker confirmation creates the variant itself: resolve that result instead of applying it twice. Use `apply_screenshot_style` only when the user/API supplies an explicit catalog/template/palette choice. Device families require appropriate source uploads; a phone source is not a tablet capture.

# Edit an existing design

Follow the [editor workflow](editor.md): `open_design` on the exact variant and language, `edit_design` with a look at every returned image, `save_design` once the person agrees. Don't reconstruct a whole design for a small change.

Use `model3D` for new devices and frame changes. Choose a catalog model and finish, with all three rotations at zero for a straight-on view. Phones can also use a calibrated `handheld-<id>` pose. Use `variant3D: "none"` for frameless UI. Keep existing Classic 2D frames on unrelated edits.

User screen numbers are usually one-based and tool screen indexes zero-based.

Read [layout decisions](screenshots/layout-decisions.md) for coordinates, styling, media, 3D, screen additions and per-size edits.

# Localize without losing authored work

- `translate_content` target screenshots creates translations from the source design. Check `list_translations` first when existing translations may contain edits. Re-running replaces their design from the source, retains localized images and reuses unchanged translated text; it can remove manual per-language design adjustments.
- `sync_design` action sync_layout copies design to non-source translations while keeping their text/images. It affects all non-source translations; use only when that matches the request.
- `sync_design` action apply_locale_screenshots assigns locale images to frames. Use explicit paths or locale folders; folder names alone do not define locale. Set `preview` to true to inspect the assignments first, particularly on screens with two devices. For exact control over one frame, open that language and use `replace_capture`.
- Render the changed languages/sizes. Check longer copy and script-specific fonts rather than assuming translation preserves fit.

# Inspect and deliver

Look at the JPEG for legibility, cropping, frame fill, background continuity and overlap. `preview_screenshot_set` renders the saved variant in any language, store size or screen selection. When no image is available, share the editor link for a saved design and say that you could not look at it. Leave drafts unsaved.

For requested store files, check `get_plan_usage` first. If access or quota is insufficient, link the exact saved variant and tell the user to choose **Export** in the dashboard. Otherwise discover `list_export_formats`, call `render_screenshots` with explicit formats/languages and a stable idempotency key, then poll `inspect_jobs` kind render. Use its succeeded manifest and exact file link. If the plan or quota blocks a render, share `error.recovery.dashboardUrl` and stop.

After an uncertain export response, keep the same key. Failed/indeterminate jobs need diagnosis before a new export. Do not call the package export just to inspect an edit.

See [edit recipes](screenshots/edit-recipes.md) for common requests and [the tool index](screenshots/tool-catalog.md) for supported inputs.
