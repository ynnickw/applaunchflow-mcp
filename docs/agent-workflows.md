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
| Screenshots | Prepare 3–10 ordered sources with the creative brief. Use the shared artwork workflow and show the gallery before applying a choice. | The dashboard owns undo history. Inspect both sides of shared edges in the preview. |
| Social graphics | Prepare 1–10 sources for any format. Include the campaign when supplied. For a chat choice, apply the selected copy angle from the prepared catalog. | Picker confirmation saves a variant. Do not apply it again. |
| Promo video and device demos | Use the dashboard candidate count and motion presets. Review a concept before saving. Device demos accept recordings and screenshots together. | Check playback and sound in the editor. |
| Store listing | Pass the requested brief, language and store to listing generation. Inspect the saved draft before making edits. | Publishing requires separate authorization and confirmation. |
| Keywords and competitors | Use Intelligence to research keywords, compare competitors, review listing plans and monitor releases. Pass creativeBrief to research_keywords in suggest mode. | Account linking and performance imports stay in the dashboard. |
| Websites | Inspect options and assets, generate a variant, edit and translate the reviewed draft, then check the proposed slug and replacement. Read site analytics and project waitlist totals. | Owner consent is required for preview links, publishing, domains and contact records. DNS records are updated at the registrar. |
| Icons | Inspect and manage icon variants through the same variant API. | Icon Composer owns artwork editing. No public icon document edit contract was found. |
| Localization | Screenshots, social graphics and promo video use the dashboard language catalog. Website and store listing translations have separate locale rules. | Check translation allowance and existing edits before overwriting. |
| Exports | Check eligibility. List, inspect or cancel queued screenshot API jobs. Poll video exports. Link to dashboard Export when allowance is insufficient. | Dashboard export history and a unified cross-editor job list are separate. |
| Other hub actions | Use inspect_store, prepare_store_change and apply_store_change for supported store operations. Review the exact proposed change before asking for confirmation. | Connect store accounts in the dashboard. Keep API keys and billing there. |

## Shared inputs

The dashboard owns the generation and translation rules in `packages/mcp-contracts/src/index.ts`. The sync script also copies the dashboard language list, screenshot limits, illustration workflow and motion presets. Update the dashboard source first, then run the MCP sync and review the generated catalogs. Keep store authorization, plan checks, rendering and persistence in the existing handlers.

## Verification and maintenance

- Compare the registered tool list with `get_capabilities` and the host. Check that app-only actions stay private. Both bundled skill catalogs must cover every model-facing tool.
- Run `npm test`, `npm run check:editor-reference`, `npm run check:claude-catalogs` and `npm run sync:dashboard -- ../applaunchflow --check` against the matching dashboard checkout.
- Check the hub model in `src/server/db/hubContent.ts`, `src/server/db/variantSummaries.ts` and `src/features/hub/lib/storeStatus.ts` in the dashboard. Public entry points are registered in `src/app/api/v1/registry.ts`. The API has separate job operations in `src/server/public-api/operations.ts`.
- Local tests use fixture data and mocked dashboard responses. They do not prove that live edits, publication, export delivery or widget image handoff work in a particular client.
