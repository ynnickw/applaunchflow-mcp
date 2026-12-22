Check that the workflow's named tools are exposed by this host. If one is absent, use the matching AppLaunchFlow editor link and explain the specific step that needs the dashboard; don't claim the step completed.

# Choose the actual surface

Resolve project, variant and language. For a new design, use the project's existing sources with `prepare_social_graphics_styles`, then immediately call `browse_social_templates` with the returned generationId/catalogKey and primaryFormat as format. No extra question is needed between preparation and display. Show the picker/URL and stop for the user's choice. Revisit with the same catalogKey, without preparing again. Picker confirmation creates the variant; don't apply twice. Use `apply_social_graphics_style` only for an explicit template/catalog choice supplied directly in chat or by an API. Most formats need 3–7 source screenshots; app_store_header can start with 1–7.

`list_variants` with contentType socialGraphics lists the existing graphics. Use `get_editing_reference(feature: "socialGraphics")` and `SOCIAL_FORMATS`/`SocialFormatDefinition` for the current formats and dimensions. Distinguish a static App Store header/search creative from an animated promo export in category creative.

Supported formats in the audited release: og, x_post, instagram_story, instagram_post, x_header, linkedin_banner, play_store_feature, app_store_event_card, app_store_event_details, app_store_header, app_store_search, ad_banner, ad_mobile_banner, ad_tablet_banner_720, ad_tablet_banner_728, ad_mrec, ad_phone_portrait, ad_phone_landscape, ad_fullscreen_landscape, ad_tablet_portrait, ad_tablet_landscape. Consult the live catalog when it changes.

# Edit and adapt

Follow the [editor workflow](editor.md) for catalog choices, scoped changes and focused previews.

Use `model3D` for new devices and frame changes. Choose a catalog model and finish, with all three rotations set to zero for a straight-on view. Phones can also use a calibrated `handheld-<id>` pose. Use `variant3D: "none"` for frameless UI. Keep existing Classic 2D frames on unrelated edits. Never add one by clearing `model3D`, using `flat`, or supplying a device ID alone.

Open one format with `open_design`, kind graphics and its `format`. If that format was never saved, the draft is derived from the primary format, or blank when nothing exists yet. Each format has exactly one screen with fixed canvas dimensions. Don't resize a layout by changing its canvas.

Coordinates follow the screenshot conventions: canvas pixels, text by its top-left corner, devices by their center, degrees for ordinary rotation and radians for 3D. For the same change in several formats, edit each one and look at it, because the ratios need different compositions.

Use `sync_design` action sync_graphics_formats with `syncFrom` only for intentional recomposition from one format: it replaces target layouts and can remove format-specific customization. An Instagram Story usually needs a different text/device composition from a wide header; keep safe margins and useful hierarchy for each ratio.

`sync_design` action update_graphics_settings sets the primary format or store platform for the variant. The platform switch affects device frames and badges across all formats/languages, not just the open format.

Use `list_translations` and `translate_content` with target graphics for localization. Re-translating an existing language replaces its layouts; don't use it for one copy correction. A targeted correction uses that language's normal edit flow.

Generated artwork makes a post or header stand out: a mascot, prop, texture or scene from your image tool with `upload_asset`, or from `generate_illustration`. Follow the artwork rules in the [custom screenshot guide](custom-screenshots.md) and reuse the drawings of the screenshot set so both match.

# Review and export

Look at the JPEG from `edit_design` or `preview_design` before assessing a design or reporting an edit. Use `render_graphics(mode: "preview")` (up to six inline) to check several saved formats together.

For delivery, use `render_graphics(mode: "export")`. Native-size/export rules come from the format definition: app_store_header is 3840×1646 and PNG without alpha; app_store_search is 1920×1280 with opaque JPEG rules. Native-only sizes and file-size ceilings must survive export. Use the actual returned files/ZIP promptly because links expire.

Preview images serve inspection, not store submission. If details look soft, improve preview resolution where the tool supports it and inspect the exported native file before asserting quality.

See [App Store headers and creative adaptation](graphics/store-creatives.md) for store-specific composition and output rules; [the tool catalog](graphics/tool-catalog.md) lists required inputs.
