# Website Studio

Use `get_website` with projectId and view `options` to discover templates, stages, fonts, device models, finishes, languages and layout limits. Add section `launch`, `hero`, `theme` or another returned section for exact fields. Section `handheld` lists frame variants. Use view `assets` for actual project screenshot paths and store destinations.

- For a new site use `generate_website` with the requested brief and ordered phone uploads. This spends generation resources and creates an unpublished variant. Keep its variantId.
- For an edit, inspect that variant with `get_website` first. Pass updatedAt as expectedUpdatedAt. On conflict, reread and reconcile. Use `update_website` for a partial patch such as `{"launch":{"stage":"soon","template":"bento"},"hero":{"headline":"Join the waitlist"}}`. Preserve unrelated fields. Arrays replace in full. Use radians for device rotation. Check mobile overrides, companion and gallery, and review in the editor.
- Use `save_website_pages` for legal, support, links and SEO. Empty strings clear fields. Use `save_website_custom_page` for one Markdown page by slug. Use `translate_website` for requested locales. Check failed locales and the returned revision. A saved edit is a draft even if isPublished is true. Check hasUnpublishedChanges.

Only the project owner can use the actions below. Get explicit approval before changes.

- `manage_website_preview` issues or revokes a private link. Issuing invalidates the previous link. Share only with the intended recipient. It expires within 30 minutes or on edit.
- Inspect view `preflight` with the proposed slug. Review store badges for live, waitlist for soon, HTTPS destination for beta, privacy, support and any replacement. Confirm the exact address, revision and displaced site before `publish_website`. Supply replaceId only for that site. Verify liveUrl and publication state. Unpublishing takes the site offline.
- Use `manage_website_domain` for status and DNS instructions. Confirm the host and optional forwarding before connecting or disconnecting. The owner updates DNS externally. Check search_status for the exact live origin before setting or clearing Google's verification token.
- Use `manage_website_campaigns` to inspect published destinations and redirect counts or create and remove branded smart links. Confirm the slug. Removal deletes the counts. Redirects do not prove installation.
- Review draft visibilityChecks. Use `manage_website_visibility` for indexing and Search Console traffic. The owner connects Google in Website Studio. Confirm before sync (resubmits the sitemap), disconnect or generating SEO suggestions. Review suggestions before saving the chosen fields in seo.
- Use view `analytics` for the variant's last 30 days. Clicks are not installs. Use `waitlist_count` for project-wide totals. Only use `list_website_signups` for requested individual contacts. Confirm the exact email before `remove_website_signup`.

[Website tool inputs](website/tool-catalog.md)
