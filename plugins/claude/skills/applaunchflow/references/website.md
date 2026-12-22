# Website drafts

Use the project’s `website` variant ID and read `get_website`. An existing draft is required. For a new site, design changes, domains or publication, use the Website Studio link from `get_capabilities`.

- Edit Privacy Policy, Terms, Support, links and SEO with `save_website` mode pages. Only supply requested changes. Empty strings clear fields.
- Create or replace one Markdown page by slug with `save_website` mode custom_page. Preserve existing content outside the requested change.
- Pass the inspected `updatedAt` as `expectedUpdatedAt`. On conflict, re-read and reconcile the requested changes with the latest draft.
- Check the saved draft with `get_website` and share its editor link. Check both `isPublished` and `hasUnpublishedChanges`. Never claim that a draft edit is live.

[Website tool inputs](website/tool-catalog.md)
