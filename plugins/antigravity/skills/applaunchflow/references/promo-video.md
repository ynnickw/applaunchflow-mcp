Check that the workflow's named tools are exposed by this host. If one is absent, use the matching AppLaunchFlow editor link and explain the specific step that needs the dashboard; don't claim the step completed.

# Understand the video request

Resolve project, promo variant, source language and intended output: store preview, social video, tablet/desktop or App Store creative. Decide whether the user wants new concepts or edits to saved work. Reuse source captures and recordings; edits don't need a new generation.

For new concepts, inspect `list_media` kind source_screenshots and call `generate_promo_video` with creative direction, deviceType and selectedScreenshotPaths in story order. It prepares/reuses exactly three transient candidates and displays the picker or its URL. Stop for the user's choice; widget confirmation persists the selected option, so don't apply twice. `apply_promo_video_candidate` is for an explicit candidate choice supplied directly in chat or by an API. Don't generate again merely to reopen the candidates or replace saved work. Pass replaceVariantId only for an explicitly requested replacement.

For an existing video, call `open_design` with kind video for the exact variant and language. It lists scenes, theme and device. `inspect_design` with detail nodes or document returns exact values. Use `get_editing_reference(feature: "promoVideo")` for scene fields and catalogs.

# Start a device-only video

Use `create_device_video` to create an animated device demo. Pick project-relative paths
from `list_media` (kind source_screenshots or recordings) and match the device type to the media.
For recordings, use `includeMetadata: true` to check duration and cloud-render suitability.
Upload new clips with `upload_asset` fileType `recording-library`. A video has up to ten inputs,
with recordings first and screenshots in selection order.

Use a built-in preset or call `generate_promo_video_motion` to draft custom keyframes. Use
`phone` for Duo and `laptop` for MacBook when generating motion. Apply the returned motion using
`customMotion`. The created variant opens in Videos and uses the same read, edit, preview and
export tools as other videos. Find migrated mockups using `list_variants` with `contentType: "promoVideo"`.

# Make a focused edit

Edit with `edit_design`: `update_scene` with dot paths for one scene, `add_scene`, `delete_scene`, `reorder_scenes`, `update_theme` for colors and type, `update_video` for music, device and format. Everything you don't name stays as it is. Read the warnings: they point out fields a scene type does not use.

Read [scene and configuration decisions](promo-video/scenes-and-controls.md) for the editor's creative options and unit differences. Video stills need a saved config, so agree on saving, call `save_design`, look at the result and continue in the returned session. On a validation failure use the returned field paths.

Keep the story clear: a hook states the benefit, feature scenes demonstrate it, a closeup draws attention to a specific interaction, and a CTA supplies the requested next step. Match density and pacing to the user's brief. Don't invent metrics, testimonials, awards or app capabilities. Keep saved copy in the chosen language, including hooks and CTAs.

# Check the result

Use `review_promo_video` mode review to look at a saved video in a compatible host. Request `strip: "scenes"`, a transition with the outgoing `sceneIndex` and `strip: "transition"`, or up to six absolute 30 fps frames. The widget renders in the browser. For a review or motion proposal, call `view_review_snapshot` immediately with the returned `review` object. The widget supplies the private PNG automatically. No manual send is needed. Describe only the frames inspected. If the widget is unavailable, provide the editor link. Only use `preview_promo_video` when a server still is appropriate.

For editable choreography use `review_promo_video` mode plan_motion with the saved variant and a plan. Options include gentle or punchy motion, hook-first ordering, beat alignment, format adaptation, camera focus points and path vertices. It returns an unsaved proposal. Check its warnings and apply the parts you want with `edit_design`. Inspect the affected transition again after a correction.

Version 3 motion tracks use scene-local frames before speed and delay. Use layer adjustments or portrait, landscape and square overrides for small changes. Leave existing keys intact. Audio clips use absolute video frames.

Check the scene's readable copy, correct screenshot, logo, badge, crop, device pose and overlays. A few stills don't establish continuous animation, audio sync or every frame; use the editor playback for those checks. Tell the user what was changed and observed in plain language, without discussing internal tools.

A conflict can mean a render is already running: avoid firing several renders or regenerating the video. Re-read current state/status and honor returned retry guidance.

# Translate and export

Use `translate_content` target video for new languages. Each is opened and edited on its own. Re-translating an existing language overwrites its localized copy edits; use a targeted edit for a correction.

Check `get_plan_usage` when export access is relevant. `export_promo_video` uses server rendering with API export entitlement and a stable idempotency key. The saved visible duration must be strictly under 30s. Don't shorten an authored video just to satisfy that limit without matching the user's intent; the dashboard offers on-device export for longer work.

Exports support category appStore, ipad, social or creative with the sizes advertised by the tool. App Store and iPad formats use MP4 at 1080p. For an alpha channel, select a social format and WebM with transparentBackground enabled. Default quality is 1080p; don't reduce it because previews are small. Poll `inspect_jobs` kind promo_export until completed and deliver the exact file link. Preserve the key after an uncertain response. A failed job is not a reason to create another paid export automatically.

See [edit recipes and review checkpoints](promo-video/edit-recipes.md), plus [the tool index](promo-video/tool-catalog.md), for specific requests and supported inputs.
