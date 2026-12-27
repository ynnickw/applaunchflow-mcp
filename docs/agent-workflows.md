# AppLaunchFlow agent workflow audit

This review covers the public MCP and skill against the dashboard’s project hub, editor contracts and public API. The dashboard owns rendering, storage, publication and validation. MCP should pass the target and requested changes to those implementations and return enough context for the agent to verify the result.

## Highest priority findings

1. **Client and server tool lists can disagree.** In the audited session the hosted server advertised 93 tools. Two were private widget actions. The client omitted three others (`compose_screenshot_layout`, `review_promo_video`, `plan_promo_motion`) and still offered the older `preview_screenshots`. A server release alone does not prove that a host refreshed its tools. Check both lists after deployment and after connector rediscovery. Version 0.16.0 sends a tool-list change notification to legacy streaming clients that skipped discovery on the deployed instance or used an obsolete preview signature. Hosts that freeze approved schemas still control refresh and approval.
2. **Content and publication are different states.** The hub combines active variants with publish history. The public project response still includes legacy completion values. It cannot establish which listing, locale or store has pending changes. A read-only publication summary from the dashboard’s existing store status logic would close this gap. Keep credentials and publishing in the dashboard.
3. **Concurrent edits can be lost.** A receipt establishes a recent read. It cannot guarantee the document stayed unchanged. Website drafts support revision checks. Other whole-document saves need equivalent server-enforced preconditions before an agent can safely resolve competing edits. Re-read the narrowest target, patch only requested fields, then verify.
4. **Visual verification depends on the host.** Validate with the real host after release. Inspect the returned pixels for the chosen device, format, language and variant. A displayed widget or a successful save alone does not establish a successful handoff. Preserve the edit and return the editor link if inspection fails.

## Coverage by workflow

| Area | Agent path | Remaining boundary |
| --- | --- | --- |
| Projects and variants | Inspect brief, fonts, linked apps, role, source counts, missing content and active variants. Manage labels and variants across all six types. | Project settings, store linking, collaborators and permissions stay in the hub. |
| Assets and brand | Discover assets across paginated folders. Inspect fonts, illustrations, stock photos, recordings and locale assignments. Upload, move or replace within scope. | Shared paths may affect multiple designs. A project-wide list of affected references before replacement would improve safety. |
| Screenshots | Read translations and exact layouts. Use the dashboard composition API, scoped transforms, format overrides and server previews. | No dashboard undo history. For visual review request a temporary snapshot with `review:true` on `preview_layout` and inspect the PNG returned by `view_review_snapshot`. |
| Social graphics | Inspect saved and derived formats, edit one format or sync selected targets, translate and verify the result. | Request `review:true` on `get_graphics_format` for an exact saved or derived format. Unsaved multi-format comparison remains unavailable. |
| Promo video and device demos | Resume generation jobs, inspect configs, propose motion, inspect frame strips, save and export. | Still frames cannot verify playback timing and sound. Use editor playback. |
| Store listing | Inspect and patch fields and existing translations. Generate or translate only when requested. | Store publication and submission status require the hub. |
| Keywords and competitors | Read linked apps, markets, tracking rows, suggestions, competitors and history. Verify changes by store and country. | Account setup, alerts and advanced analysis remain separate. Beta Intelligence is excluded. |
| Websites | Inspect options and assets, generate a variant, edit and translate the reviewed draft, then check the proposed slug and replacement. Read site analytics and project waitlist totals. | Owner consent is required for preview links, publishing, domains and contact records. DNS records are updated at the registrar. |
| Icons | Inspect and manage icon variants through the same variant API. | Icon Composer owns artwork editing. No public icon document edit contract was found. |
| Localization | Inspect the relevant feature and language before translating. Verify the target after changes. | No single cross-editor locale coverage report. Re-running translation may overwrite local edits. |
| Exports | Check eligibility. List, inspect or cancel queued screenshot API jobs. Poll video exports. Link to dashboard Export when allowance is insufficient. | Dashboard export history and a unified cross-editor job list are separate. |
| Other hub actions | Use project-specific handoff links for connections, publishing, product pages, A/B tests, reviews, API keys and billing. | These actions were left in the dashboard. No account, store or production changes were made. |

## Verification and maintenance

- Compare the registered tool list with `get_capabilities` and the host. Check that the two app-only actions remain private. Both bundled skill catalogs must cover every model-facing tool.
- Run `npm test`, `npm run check:editor-reference`, `npm run check:claude-catalogs` and `npm run sync:dashboard -- ../applaunchflow --check` against the matching dashboard checkout.
- Check the hub model in `src/server/db/hubContent.ts`, `src/server/db/variantSummaries.ts` and `src/features/hub/lib/storeStatus.ts` in the dashboard. Public entry points are registered in `src/app/api/v1/registry.ts`. The API has separate job operations in `src/server/public-api/operations.ts`.
- Local tests use fixture data and mocked dashboard responses. They do not prove that live edits, publication, export delivery or widget image handoff work in a particular client.
