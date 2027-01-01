<p align="center">
  <a href="https://www.applaunchflow.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/logo-full-dark.svg">
      <img src="assets/logo-full.svg" width="280" alt="AppLaunchFlow">
    </picture>
  </a>
</p>

<h1 align="center">Create launch assets with your AI assistant</h1>

<p align="center">
  Design App Store and Google Play screenshots, social graphics, and promo videos with AppLaunchFlow's cloud-hosted MCP for ChatGPT, Claude, Codex, and Cursor.
</p>

<p align="center">
  <a href="#connect"><strong>Connect to the hosted MCP</strong></a> ·
  <a href="https://chatgpt.com/plugins/plugin_asdk_app_6a7ba484063481919e57818427551c55"><strong>Install the official ChatGPT plugin</strong></a>
</p>

<p align="center">
  <a href="https://www.applaunchflow.com/app-store-screenshots-mcp">Watch the MCP demo</a> ·
  <a href="https://www.applaunchflow.com/">AppLaunchFlow website</a>
</p>

<p align="center">
  <a href="https://www.applaunchflow.com/app-store-screenshots-mcp">
    <img src="assets/mcp-demo.jpg" width="720" alt="App Store screenshots localized into German with AppLaunchFlow MCP">
  </a>
</p>

## What you can do

- **Design store screenshots.** Use your app's existing screenshots to compare personalized layouts, choose a style, and refine the headlines, colors, and device frames.
- **Art-direct screenshots for phones, tablets and desktops.** `compose_screenshot_layout` uses the dashboard API to adapt dashboard templates or 20 gallery designs to your own captures, copy, brand colors and artwork. The [custom design guide](plugins/claude/skills/applaunchflow/references/custom-screenshots.md) includes a working draft, image preparation and an editable save workflow.
- **Compare drafts before saving.** Call `preview_screenshot_set` with a project ID and one complete layout to inspect a stitched JPEG. Use `preview_layout` with `browserPreview:true` for a private single-use link.
- **Inspect and refine designs.** Browse 3D devices, handheld poses, illustrations and effects with `browse_editor_catalog`. Inspect a sheet or pose with `preview_editor_catalog`. Use `get_layout` to read the document, then `transform_layout` for precise changes to slide order, layers, text runs or colors. [Editing guide](plugins/claude/skills/applaunchflow/references/editor.md)
- **Localize your launch.** Translate screenshot captions and App Store or Google Play listing copy in the same project.
- **Create graphics and videos.** Make social graphics and AI promo videos from your app screenshots, or animate screenshots and recordings in device demos. Preview and continue editing in AppLaunchFlow.

## Connect

AppLaunchFlow runs and updates the MCP server in the cloud. Add the Streamable
HTTP endpoint to your client, then sign in and approve access to your
AppLaunchFlow account in your browser via OAuth 2.1 with PKCE.

```text
https://mcp.applaunchflow.com/mcp
```

### ChatGPT

Install the [official AppLaunchFlow plugin for ChatGPT](https://chatgpt.com/plugins/plugin_asdk_app_6a7ba484063481919e57818427551c55),
sign in, and mention `@AppLaunchFlow` in chat. The plugin connects to the hosted
MCP server.

For a custom connector in ChatGPT, use the hosted URL above or run
`npx -y applaunchflow connect chatgpt` to print it.

### Codex

The shortest setup command configures the hosted connector and opens OAuth:

```bash
npx -y applaunchflow connect codex
```

Useful follow-up commands:

```bash
npx -y applaunchflow status
npx -y applaunchflow disconnect
```

The equivalent native Codex commands are:

```bash
codex mcp add applaunchflow --url https://mcp.applaunchflow.com/mcp
codex mcp login applaunchflow
codex mcp get applaunchflow
codex mcp remove applaunchflow
```

### Claude Code

The same setup command is available for Claude Code. `connect` replaces a legacy
AppLaunchFlow entry when necessary, adds the hosted HTTP connector, and opens
OAuth sign-in:

```bash
npx -y applaunchflow connect claude
npx -y applaunchflow status claude
npx -y applaunchflow disconnect claude
```

The equivalent native Claude Code commands are:

```bash
claude mcp add --transport http applaunchflow https://mcp.applaunchflow.com/mcp
claude mcp login applaunchflow
```

### Claude on web or desktop

Open **Customize → Connectors**, add a custom connector, and enter
`https://mcp.applaunchflow.com/mcp`. Sign in, then enable AppLaunchFlow in your chat.

### Google Antigravity

Install the plugin and sign in to AppLaunchFlow when Antigravity prompts you.

```bash
agy plugin install https://github.com/ynnickw/applaunchflow-mcp/tree/main/plugins/antigravity
```

The [Antigravity plugin guide](plugins/antigravity/README.md) covers setup and
starter workflows.

### Cursor marketplace plugin

Use the packaged Cursor plugin or add the hosted URL under `mcpServers` in
`.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "applaunchflow": {
      "url": "https://mcp.applaunchflow.com/mcp"
    }
  }
}
```

Authorize AppLaunchFlow in Cursor's MCP settings. If you switch to the plugin
from a manual configuration, disable the duplicate entry.

### Replit

[![Add to Replit](https://replit.com/badge?caption=Add%20to%20Replit)](https://replit.com/integrations?mcp=eyJkaXNwbGF5TmFtZSI6IkFwcExhdW5jaEZsb3ciLCJiYXNlVXJsIjoiaHR0cHM6Ly9tY3AuYXBwbGF1bmNoZmxvdy5jb20vbWNwIn0=)

Confirm the connection, sign in to AppLaunchFlow, and ask Replit Agent to use
it. To add it by hand, open **Settings → Integrations → Your integrations**,
select **Add custom → Add personal MCP server**, and enter the hosted URL.

### Lovable

1. Open [Connectors](https://lovable.dev/dashboard?connectors), select
   **Add custom**, then **MCP server**.
2. Name the server `AppLaunchFlow`, enter `https://mcp.applaunchflow.com/mcp`,
   and keep **OAuth** selected.
3. Select **Add & authorize** and sign in to AppLaunchFlow.

Lovable asks for approval before AppLaunchFlow changes a project.

### Other MCP clients

Add the [hosted endpoint](#connect) to any client that supports Streamable HTTP
and OAuth. Run `npx -y applaunchflow url` to print the endpoint. See the
[MCP setup guide](https://dashboard.applaunchflow.com/docs/mcp) for more detail.

### Claude Code plugin

This repository is also a distributable Claude Code plugin. Its
`.claude-plugin/plugin.json` manifest bundles the hosted OAuth connector from
`.mcp.json`, so users do not need to copy a server configuration manually.

To validate or try the plugin directly from a clone:

```bash
claude plugin validate . --strict
claude --plugin-dir .
```

Claude Code starts the hosted connector when the plugin is enabled and opens
the AppLaunchFlow OAuth flow when authentication is required.

## Try it

Once connected, ask your assistant to work with a project you choose.

> Design a five-screen iPhone set from my existing captures. Choose an art direction for my audience, use a recurring accent and highlight one real UI detail. Preview the set and fix any problems before showing it to me. Leave it unsaved.

> Show my AppLaunchFlow projects, then use my existing screenshots to prepare App Store screenshot styles for the project I pick.

> Translate my screenshot headlines into German and French and show me the previews.

> Create a device demo using my screen recording and open it in the video editor.

## Export allowance and Growth

Create and edit with the Claude and ChatGPT MCP extensions. Pro includes **5 automated export jobs per month** shared across projects, API keys and MCP clients. One job covers its requested languages and device formats. Editor downloads are separate.

Growth includes Pro, competitor keyword research and server-side API and MCP exports without a monthly job cap. Rate, job-size and AI generation limits still apply. [See availability and regional pricing](https://www.applaunchflow.com/pricing).

Use `await client.getApiUsage()` (requires `exports:read`) to check `used`, `remaining`, `unlimited` and `resetsAt`. The API returns HTTP 402 with code `api_export_quota_exhausted` when the monthly allowance is exhausted, and HTTP 403 with `api_pro_required` without an eligible subscription. Replaying the same idempotency key does not spend another export. Failed and canceled jobs restore their credit; an uncertain dispatch remains reserved until its outcome is known. Polling and downloads are included.

## Official API and CI releases

The MCP and the Node SDK now share the versioned `/api/v1` API. Import `AppLaunchFlow` from `applaunchflow/api` for project-scoped API key authentication, active-variant editing, asynchronous renders and checksum-verified downloads. Browser OAuth remains the normal way to connect MCP.

Use the [CI and Fastlane example](examples/README.md). Update captures and localized copy directly in the active variant, then render with `projectId`, `languages` and `formats`. CI keys need asset, design read/write and export scopes. [HTTP API reference](https://dashboard.applaunchflow.com/docs/api).

## Hosted service

### Editor knowledge and configuration reference

The MCP connector does not train or replace the user's model. It supplies
server instructions, read/edit tools and an on-demand configuration reference.
Before any edit, the instructions direct the assistant to
`get_editing_reference(feature)`, then to retrieve the relevant named symbols.
This also works in clients that do not expose MCP resource browsing.

Supported features are `screenshots`, `socialGraphics`, and `promoVideo`. The index includes the full persisted types, API/renderer validators,
device/format/music/motion catalogs, units, bounds, defaults, and read-before-save
workflows. Examples: `ScreenshotNode` for overflow/crop/status bars,
`Model3DConfig` for laptop lids, `MultiPhoneContentSchema` for promo slots,
and `DeviceCustomMotionSchema` for keyed folds and lid motion. Complete
references are also available at `applaunchflow://editing/<feature>`; the existing
layout and video-config resource URLs resolve to these current references.

The checked-in reference is generated from an explicit allowlist of dashboard
contracts. It contains no project data or secrets and has no runtime dependency
on a dashboard checkout. To refresh and verify it against the dashboard release:

```bash
APPLAUNCHFLOW_DASHBOARD_PATH=../applaunchflow npm run sync:editor-reference
APPLAUNCHFLOW_DASHBOARD_PATH=../applaunchflow npm run check:editor-reference
npm test
```

Run the drift check whenever editor contracts change and before publishing the
connector alongside a dashboard release. Passing MCP tests alone does not prove
the deployed dashboard matches the snapshot. UI-only actions (selection, undo,
browser rendering, recording camera input) are not persisted configuration and
must not be advertised as MCP tools. Models can still make mistakes: preserve
unrelated fields, read back after saving and verify visual composition where a
preview is available.

### Device-only videos and migrated mockups

Use `create_device_video` to save a device demo from project screenshots or recordings. Use
`list_source_screenshots` for screenshots, `list_video_recordings` for clips, and
`generate_promo_video_motion` for prompt-driven keyframes. The tool returns a Video variant
and an editor link. Use `list_variants(contentType: "promoVideo")` to find migrated mockups,
then use `get_promo_video`, `update_promo_video`, `review_promo_video`, and
`export_promo_video` tools. The old Mockups tools were retired in 0.9.0.

### Local promo video review

Use `review_promo_video` for browser playback and frame strips. The widget renders the selected frames locally and automatically stores a private PNG for the requesting user. Pass the returned `review` object directly to `view_review_snapshot` to wait for the PNG. The image expires after 15 minutes. This requires unrestricted preview access, a host that runs MCP Apps and allows app tool calls, and the snapshot permission. No follow-up chat message is sent. A reference alone does not establish that frames were rendered.

Use `plan_promo_motion` to preview proposed changes on a saved variant. It returns an editable configuration. Applying the proposal requires a separate authorized update with a fresh read receipt.

### Inline screenshot picker

`prepare_screenshot_styles` prepares a catalog, then `browse_templates` displays
its cached V1/V2 picker in MCP Apps-compatible hosts. The agent completes both
steps before waiting for the user's choice. Reopen with the same catalogKey;
no generation or saved variant is needed to browse. Social graphics uses
`prepare_social_graphics_styles` then `browse_social_templates`. There are no
additional render tools. Promo videos keep their existing asynchronous picker.
Variants are created only after explicit selection through the authenticated
tool bridge; all hosts retain the full-gallery link.
See [local testing and deployment notes](docs/inline-picker.md).

The public Streamable HTTP service uses OAuth 2.1 authorization code flow with
PKCE through the AppLaunchFlow dashboard.

```bash
npm ci
npm run build
APPLAUNCHFLOW_BASE_URL=https://dashboard.applaunchflow.com \
APPLAUNCHFLOW_MCP_PUBLIC_URL=https://mcp.applaunchflow.com \
PORT=8787 \
npm run start:http
```

Public endpoints:

- MCP: `https://mcp.applaunchflow.com/mcp`
- Protected resource metadata: `https://mcp.applaunchflow.com/.well-known/oauth-protected-resource`
- Health: `https://mcp.applaunchflow.com/healthz`

## Official MCP Registry

AppLaunchFlow is published as `io.github.ynnickw/applaunchflow` in the official
MCP Registry. The checked-in [`server.json`](server.json) is the canonical
registry manifest and points clients to the hosted OAuth connector.

Registry publication runs automatically from GitHub Actions when the manifest
changes on `main`. Keep the manifest version aligned with `package.json`; the
test suite enforces this before publication.

`APPLAUNCHFLOW_MCP_PUBLIC_URL` may be either the origin or the full `/mcp`
URL; both services normalize it to the same canonical resource URL. Set
`APPLAUNCHFLOW_MCP_PUBLIC_URL=https://mcp.applaunchflow.com/mcp` and
`NEXT_PUBLIC_APP_URL=https://dashboard.applaunchflow.com` on the dashboard.

The included `Dockerfile` produces a non-root OCI image for the hosted server.
The MCP host and dashboard must both be served through public HTTPS in
production. Do not expose the Node process directly without a TLS-terminating
platform or reverse proxy.

## Personalized style workflow

Screenshot and social-graphics styles are prepared once for the selected app screenshots, then the chosen style is applied from cache. This lets users compare styles without paying for another AI call when they choose one.

Screenshot preparation reuses the project's saved illustrations. If the pack is missing, it can use one illustration generation from the plan to create the same artwork as the dashboard from the selected screens and app details. A complete pack contains four pictures, two panoramic backgrounds and four objects. Each template uses the pieces that fit its layout. A cached catalog can also receive a missing pack. If generation is unavailable, the templates keep their built-in artwork. Opening a gallery, previewing, applying a style and reading `get_project_artwork` never start illustration generation.

For App Store screenshots:

1. `list_source_screenshots`
2. `prepare_screenshot_styles` with 3-10 ordered paths
3. `browse_templates` with the returned generationId/catalogKey and requested deviceType displays the cached picker. Compare V1/V2, then confirm the choice; the picker creates the new variant and opens the editor.

`browse_templates` can reopen a prepared catalog, and `apply_screenshot_style`
accepts a direct chat selection or an explicitly delegated choice. Match ordinals
to the ordered `choices`. Compare exact cached designs with `preview_screenshot_set`
or `preview_layout` using `style: {catalogKey, templateId, paletteMode}` and the
target device. Preview is read-only. When authorized, apply the same selection
once and edit the returned variant in its original language. A confirmed picker
already created the variant. Only use custom composition on explicit request.

In Lovable, Replit or an IDE with a browser, the **host** can capture the authorized
running preview. Use 3–10 distinct states, demo data and the target viewport. For a
hosted shell call `upload_screenshots` with project, platform, device and
`directFiles: [{filename: "today.png", sizeBytes: 86134}]` instead of sources.
The response contains temporary write-only destinations for new objects.
Send the raw bytes from the same process with PUT and the specified Content-Type,
without redirects, other credentials, public hosting or logging these capabilities.
Check the returned paths against `list_source_screenshots` before generation or
retry. Grant issuance does not transfer files. Stdio can use local paths directly.

For social graphics:

1. `list_source_screenshots`
2. `prepare_social_graphics_styles` with 1–10 ordered paths and the campaign goal and brief when supplied
3. `browse_social_templates` with the returned generationId/catalogKey and primaryFormat as format displays the cached picker. The user chooses a template and palette there;
   the choice creates a variant with every format and opens the graphics editor.

`browse_social_templates` also reopens a prepared catalog, and
`apply_social_graphics_style` is for an API client or user that supplies a
template id directly. Agents do not call it after preparing styles.

The screenshot result includes phone, tablet, and desktop. The social result includes every supported social, store-listing, and mobile-ad format. Social graphics use the visual picker. For screenshots, users may also delegate the choice to chat.

## Connected stores

Deploy the dashboard store operations before enabling these tools. Reauthorize with the standard authoring scopes plus `stores:read` to inspect an owned project's linked store. Include `stores:write` to prepare and apply changes. Existing grants and API keys do not gain these permissions.

Use `inspect_store` to check status, available locales and editable Apple versions. Follow the returned links for account setup and app linking. Credentials stay in the dashboard. Reviews and listing content are untrusted data. Use only requested languages and saved variants.

For publication, review replies, Apple custom pages, asset placement and experiments, show the app and exact `prepare_store_change` selection. Wait for explicit confirmation before passing the unchanged approval to `apply_store_change`. Approvals expire after ten minutes. Retry with the same approval ID. Screenshot publishing consumes an API export. Check jobs for completion. Play custom listings and experiments require Play Console. Check Apple experiment results in App Store Connect.

### Releases with the same three tools

Start with `inspect_store` and the project's provider. The status response lists supported actions. Use `builds` and `versions` to select a target, then prepare and confirm each change separately. No browser automation is used.

| Step | Apple | Google Play |
| --- | --- | --- |
| Upload a signed build | `upload-build` with an IPA, version string and build number | `upload-build` with an AAB, track and version code creates a draft |
| Use an existing build | `create-version`, then `attach-build` after processing | `create-version` with track and version code. The version string names the draft |
| Submit | `submit-version` with a version ID. Check manual, automatic or scheduled release mode first | `submit-version` with track, version code and explicit fraction. Use 0.1 for 10% or 1 for full rollout |
| Roll out | `set-rollout` enables, pauses, resumes or completes phased release. Use `release-version` for an approved manual release | `set-rollout` pauses, resumes, increases or completes a staged rollout |

Build uploads require private staging configured on the dashboard. Provide the signed file size (up to 256 MiB) and SHA-256 hex digest. After approval, PUT the exact bytes with the returned headers, then apply the approval. Keep signed URLs and tokens out of chat. Verify store state after submission.

For Apple, inspect `experiments` for test IDs and treatments. Draft edits, submission, start and stop are separate actions. Check conversion results in App Store Connect. Never infer a winning treatment from the test state.

## Scope, plans and limits

`get_capabilities` lists, per area, the tools this server exposes and the
editor URL, plus dashboard-only steps (store authorization, app linking, icon artwork,
dashboard export history, collaborators, API keys, billing) with a deep link for
each. Pass `projectId` for project links. `get_plan_usage` reports the monthly
API export allowance and, with `projectId`, keyword and competitor limits.
Check `apiExports.eligible` before exporting. Accounts without API export
access have zero usable API exports. If access or the remaining allowance
cannot cover the requested jobs, direct the user to **Export** on the saved
design in the dashboard. Export rejections include `error.recovery.dashboardUrl`
with the requested variant when supplied.

`get_project` returns the brief, font families, access role, linked stores,
missing deliverables, variant status, website publication state and device
counts such as `assets.screenshotCountsByPlatform.mobile.android`. Each editor
has its own variants. Use `rename_variant` to relabel one without switching it.
### Website Studio

Use `get_website` with `view: "options"` for supported designs or `view: "assets"` for project images. Generate a new unpublished variant with `generate_website`. For an existing variant, pass its `updatedAt` as `expectedUpdatedAt` to `update_website` or `translate_website`. Review partial translation failures. The two page-saving tools remain available.

Use `view: "preflight"` with the proposed slug before `publish_website`. Confirm the exact revision, address and any site being replaced. `manage_website_preview` creates or revokes short-lived private links. `manage_website_domain` handles domains and Google verification metadata. Apply DNS records at the registrar.

Use `manage_website_campaigns` for branded smart links and redirect counts, and `manage_website_visibility` for SEO suggestions, Search Console data and sitemap submission. Connect Google in Website Studio.

Use `view: "analytics"` for 30-day site activity or `view: "waitlist_count"` for project totals. Limit `list_website_signups` and `remove_website_signup` to explicit requests for individual contacts.

**Rollout order** — Apply the website launch, draft creation and campaign visibility migrations, then deploy the Website Studio API before this server. Website reads and draft changes use the existing content permissions. Preview links, publication, domains, smart links, search visibility and individual contacts require the project owner's OAuth connection with editing access. No extra permission or reconnect is needed.

Recover screenshot API jobs with `list_release_renders`. Use `get_release_render`
for the selected job's validation and download. Only `cancel_release_render`
can cancel a queued API job, with explicit confirmation before dispatch.
See the [agent workflow audit](docs/agent-workflows.md) for coverage and limitations.

### Screenshot previews

Call `preview_screenshot_set` to inspect one continuous low-resolution JPEG
directly in chat. The server renders up to ten screens in design order. Use
`screens` for a zero-based selection. Include both sides of a shared edge.
Keep the full layout in the request. When a job is pending, use `get_screenshot_preview`
with just `projectId` and `previewId`. Inspect the image before assessing
the result. Each new render uses the preview allowance. Identical results
can be reused privately for up to 24 hours. No design is saved or export credit
used. Use the export workflow for final files.

For the same server renderer with an optional private browser link use `preview_layout`. Both tools take
`projectId` and one of the following inputs.

- Supply `layout` for a complete unsaved draft with project-relative asset paths.
- Supply `variantId` for a saved design, or omit both to inspect the active variant.

For `preview_layout` choose up to six distinct zero-based `screens` in each request. The default
is the first six. Include `language`, `device`, `platform` and `displaySize`
as needed. For example, use `"platform":"android","displaySize":"play-high"`
for the Google Play phone layout. Use `get_layout` before an edit.

The dashboard validates access and renders screenshots on the server. Reads,
saves and structural checks (visual: false) do not request images. For browser
inspection use `preview_layout` with `browserPreview: true`. The private link
is valid once for five minutes. Never publish it or send it to a link inspector.
Wait for `main[data-preview-state="ready"]`. The browser receives a JPEG and
no project asset URLs. Request another link after a reload.

Social graphics retain their client renderer. On widget hosts pass `review: true`
to `preview_graphics`, then pass the returned review object to
`view_review_snapshot`. For private WebGL browser inspection use
`browserPreview: true` instead.

Apply the browser-preview migration and deploy the dashboard before enabling this workflow in the connector.
Clients with older tool schemas can omit `review`.
Hosts can receive preview images silently in model context. The widget never starts a chat turn. Substituted fonts disable snapshot sharing. Hosts without widget support
receive an editor link for saved designs. Drafts remain unsaved.

The screenshot preview API keeps `clientPreview: true` for compatibility.
It normally returns a signed layout and selected indices. Add `serverPreview: true`
to request a private JPEG or poll with `previewId`. Use a new idempotency key for each request.
It never launches an export or returns rendered image URLs.

Plan and quota rejections (`VARIANT_LIMIT_REACHED`, `PROJECT_LIMIT_REACHED`,
`keyword_limit`, `competitor_limit`, translation gating, `api_export_quota_exhausted`,
`api_pro_required`) return `error.recovery` with `retryable: false`, guidance
and an `upgradeUrl`. HTTP 429 and temporary ASO outages are retryable. Check the saved state before repeating a write. Paid variant caps
(`VARIANT_CAP_REACHED`) return non-retryable guidance without an upgrade URL.

Other tools in this area:

- Store listing text: `get_store_listing`, `generate_store_listing`,
  `update_store_listing` (merges only the fields passed, enforces store
  character limits), `translate_store_listing`.
- ASO: `get_aso_overview`, `list_keywords` and `research_keywords` read tracked ranks,
  ideas and scores. Before tracking a batch, use `get_aso_overview` with
  `view: "coverage"` to check countries by store, remaining keyword slots and
  competitor limits. Each distinct keyword, country and language combination
  counts once across the owner's projects and stores. `update_keywords` makes
  scoped changes. These tools return data only.
  `show_aso_view` draws one small card for the result: the picked keywords, one keyword, a
  listing draft next to the published text, or the effect of a release.
  [ASO workflows](plugins/claude/skills/applaunchflow/references/keywords.md) cover
  app research, competitor sets, listing plans, alerts and release comparisons.
- Variants: `create_variant` makes an empty variant. The first variant of a
  content type becomes active automatically. Later variants start inactive.
  The saved variant limit per project and content type is 2 on Free and 30
  on Pro, Growth or an active Launch Pass.
  `duplicate_variant` copies content and returns an editor URL;
  `set_active_variant` refuses empty variants; `delete_variant` needs
  `confirm: true`.
- `create_project` accepts `appStore` (Apple id or apps.apple.com URL) to import
  name, category, description and icon and link the app.
- Tools that take `generationId` also accept `projectId`; both are the project id.

## Releasing

1. Resync the editor reference against the dashboard commit being released and
   review the diff:
   `APPLAUNCHFLOW_DASHBOARD_PATH=../applaunchflow npm run sync:editor-reference`
2. Bump the version in every manifest (see `scripts/release-consistency.mjs`).
3. `APPLAUNCHFLOW_DASHBOARD_PATH=../applaunchflow npm run release:preflight`
   checks the reference against that dashboard and writes
   `editor-reference.lock.json` for the new version. It refuses when the
   reference is stale.
4. `npm test`, commit (including the lock file) and merge.

CI and the npm publish workflow run `release-preflight.mjs --verify`, which
refuses a version increase without a lock written for exactly that version and
reference content and shared workflow files. The dashboard repo runs the opposite check
(`npm run check:mcp-editor-reference` there), so a dashboard contract change is
flagged before the MCP is resynced.

### Dashboard dependencies by release

**ASO migration (unreleased)** requires the dashboard Intelligence gateway and
`/mcp-assets/intelligence-view.html` first. Verify `get_aso_overview` with
`view: "access"` for the intended rollout accounts. A disabled project cannot use
the new keyword tools. Keep the existing connector available until those projects
have access. Refresh host tool lists after the switch and update saved workflows.

OAuth metadata offers `stores:*` only when the connected
dashboard lists them, so an older dashboard never blocks sign-in.

| Previous operation | Replacement |
| --- | --- |
| `add_keywords`, `remove_keywords` | `update_keywords` with `addKeywords` or `removeKeywordIds` |
| `suggest_keywords` | `research_keywords` with `mode: "suggest"` |
| `list_keyword_competitors`, `suggest_keyword_competitors` | `get_competitors` for the selected store |
| `add_keyword_competitors`, `remove_keyword_competitors` | `update_competitors` with `action: "add"` or `"remove"` |

`get_keyword_history` now requires both `projectId` and `trackedKeywordId`.
Use `list_keywords` for the tracked IDs. Check each affected store after writes.
Existing tracking and alert settings use the same underlying tables. Avoid
re-adding tracked terms as part of the connector rollout.

Before switching a host, compare a known tracked term and its history in the
dashboard and the connector. Check the same store, country and language. Open
the term from the keyword card, return to the list, then follow the dashboard
link. In a text-only client, check that a missing rank stays unknown. Store
linking, report setup and imports, and CSV downloads stay in the dashboard.

**0.25.0** supports a standalone `projects:read` OAuth grant for saved designs and previews. Omit the scope to retain the authoring default. Use dashboard commit `8624aa5c5` or later. [Revision workflows](STUDIO.md) cover grouped titles and partial comparisons. Ready revision previews can be reused on the same MCP worker for 30 seconds after access is checked. The private dashboard preview cache still applies across workers.

**0.24.0** requires the private design revisions API and conditional screenshot saves in dashboard commit `11bb28dc7` or later. [Session workflow and compact catalog](STUDIO.md).

**0.23.0** requires the preview Lambda and the dashboard server preview endpoint. Deploy them before the connector.

**0.18.0** needs the dashboard store gateway and OAuth scope support deployed first. See [Connected stores](#connected-stores).

**0.17.1** marks snapshot retrieval as a one-time action because it consumes the temporary PNG. Saved designs and source assets stay intact.

**0.17.0** adds optional widget review and single-use browser previews for screenshots and social graphics. Apply the dashboard migration for browser previews before deployment. Review PNGs are deleted on first retrieval.

**0.16.1** fixes saved previews for hosts that still call `preview_screenshots` with a matching `Mcp-Name` header. Conflicting tool names are rejected before any dashboard call.

**0.16.0** adds project and variant context, asset pagination, website draft revision checks, screenshot job recovery and catalog refresh for compatible hosted clients. A pre-0.13 preview request is forwarded to the same client-side preview workflow. Legacy image sizing is ignored and the six-screen limit still applies. Clients that pin approved tools may require a tool refresh and approval in their host.

This release requires the dashboard screenshot composition API. Deploy the dashboard first. The MCP forwards draft inputs and edits. The dashboard supplies templates, gallery directions, device conversion, artwork references and native editable layouts. Its existing client widget renders previews. Replace legacy `screenshotMotif` uploads with project artwork, shared library paths or dashboard element IDs. Already uploaded illustrations keep their paths.

**0.15.0** adds local promo video review and motion proposals. Deploy the dashboard with the video snapshot API, widget and v3 Remotion renderer first. Video review requires a host that runs the widget and permits app tool calls.

**0.14.0** uses the quiet layout widget and adds `compose_screenshot_layout` for iPhone drafts. Call it with `{}` to browse directions. Both `preview_layout.layout` and `save_layout.mobileLayout` accept the same `{composition: inputs}` wrapper. Deploy the dashboard widget first.

**0.13.0** requires the dashboard API for client-rendered previews. Deploy the dashboard first. Replace calls to `preview_screenshots` with `preview_layout` and pass a saved `variantId` or omit it for the active variant. Drafts use `layout`. Remove `maxEdge`, `format` and `delivery` from preview requests. Hosts need widget support to show the result.

**Release ordering:** 0.7.0 requires the dashboard v1 API and validating bundler to be enabled before this MCP/SDK release is published or deployed.

**Release ordering:** 0.8.0 requires dashboard PR #282 (new v1 routes for previews, exports, translation and validation) and the Remotion site redeployed from that commit before this release is published or deployed.

**Release ordering:** 0.8.4 requires the dashboard widget decoder supporting private
`payloadJson` catalogs. Deploy that backwards-compatible decoder before the MCP:
screenshot/social layouts are now transported as opaque JSON, matching the promo
picker, while model-visible summaries remain unchanged. Widget metadata fingerprints
also invalidate cached resources when the trusted store-icon CSP changes.

**Release ordering:** 0.8.5 moves screenshot/social picker display to the existing
read-only browse tools. Deploy dashboard support for discovery results before the
MCP. Preparation still supports progress for long requests, but no longer owns a
widget; browsing reads the prepared catalog without generation or mutation.

**Release ordering:** 0.9.0 requires the dashboard to expose `POST /api/v1/promovideo/create-device-only` before this MCP release is published or deployed.

For Cursor marketplace updates, validate with `npm test` and submit the public
repository through the [Cursor marketplace publisher](https://cursor.com/marketplace/publish).
Cursor reviews listings independently of npm and the MCP Registry. The plugin
version tracks its packaging release, and the hosted server can receive updates
independently.

## Development

Use the dashboard workflow for each MCP action. Keep generation, selection
limits, defaults, permissions and billing in the dashboard. Call the existing
API or share its workflow through `scripts/dashboard-contracts.mjs` when the UI
coordinates multiple requests. Change the dashboard source first and run
`npm run sync:dashboard -- <dashboard-checkout>`. Keep authentication, file
transfer and chat presentation in the connector. Test the same inputs through
both clients, including reuse and failure cases.

```bash
npm ci
npm run dev
```

Run `npm test` before publishing or deploying. See
[`docs/openai-submission.md`](docs/openai-submission.md) for the final OpenAI
submission checklist and manual test cases.

## Showing results in chat

Keep lookups, edits and preparation silent. Show the final screenshot set or
`preview_graphics` for the requested format. When comparing drafts, show the
labeled images together. Share one editor link with a brief description.
For new videos, poll `get_promo_video_generation` only while pending. Once
ready, show `browse_promo_concepts` with the project ID, candidate key and
any approved replacement target. Let the user choose once.

## Embedded project and asset lists

Use `list_projects` and `list_assets` for background lookups. They return data
without opening a widget. Screenshot layout reads, saves and transforms stay
quiet too. Use `preview_screenshot_set` or `compare_screenshot_designs` when
the user needs a gallery. Edits and reviews can return images directly.

Resolve project names silently and clarify ambiguous matches in text. Only on explicit request, use the visual browsers. In the full catalog, `browse_projects` shows a compact list with app icons, explicit project selection,
and dashboard links. `browse_assets` shows uploaded screenshots, illustrations,
icons, recordings, backgrounds, fonts, and music/clips using the same browser
component as the dashboard Hub. The Upload button accepts up to 10 files per
batch (25 MB per file), with progress and a refreshed list after completion.
Screenshots use the selected device/platform folder; other uploads use the
selected asset tab. Uploading stores files only: it does not replace the app
icon, apply a design, register a font family, or overwrite existing assets.
Asset deletion remains an explicitly confirmed action in the Hub.

The app-only `prepare_asset_upload` tool uses the connected account to authorize
one uniquely named storage object. Its signed URL is returned in widget
metadata (with the Cursor compatibility fallback described below). The browser sends the file bytes directly to storage; neither file
contents nor account credentials pass through the model. Refreshing calls the
read-only `list_assets` tool. No upload is triggered by merely opening the list.

Project selection uses standard MCP Apps messaging, or ChatGPT's native
`sendFollowUpMessage` bridge when the host does not advertise text messaging.
Hosts with neither retain the exact copy/paste fallback. A failed/ambiguous send
is never automatically retried through another bridge.

Cursor currently drops tool-result `_meta` before delivering results to embedded
apps. For HTTP requests with a `Cursor/` user agent, the connector mirrors only
the seven known widget payloads into `structuredContent.widgetDataJson`.
All five widgets prefer `_meta` and accept this structured fallback, including
asset-folder and upload responses. Structured content can be model-visible;
never add arbitrary metadata or account credentials to this allowlist. ChatGPT
and Claude keep their original metadata-only delivery. Test the stripped-metadata
path with the dashboard harness `?picker=projects&scenario=cursor` (also supports
`assets`, `screenshots`, `social`, and `promo`).

For maintainers, regenerate the packaged list views and shared contracts with
`npm run sync:dashboard -- /absolute/path/to/dashboard`. Add `--check` to verify
they match without updating the connector artifacts. `npm test` checks artifact
integrity and contract hashes without requiring another checkout or network.
Existing screenshot, social and promo picker behavior is unchanged.

Widget resource URIs include a fingerprint of their sandbox/CSP metadata as well
as the bundle or UI version. A metadata-only fix therefore gets a new cache key,
including in hosts that cache resource documents for an entire conversation.
Generic MCP Apps metadata leaves sandbox identity to the host; the dedicated
OpenAI domain is declared only through `openai/widgetDomain`. Known, well-formed
older widget version/digest URIs still resolve to the current public UI payload,
without changing account authorization or expanding CSP origins.


### Hosted MCP runtime metrics

Set both `APPLAUNCHFLOW_MCP_POSTHOG_KEY` (the PostHog project token, not a personal
API key) and `APPLAUNCHFLOW_MCP_POSTHOG_HOST` (for example,
`https://eu.i.posthog.com`) for the required hosted `$mcp_tool_call` events.
Use the ingestion host for the same project that receives dashboard/landing events.
The hosted server refuses to start if either variable is missing or the host is invalid.
Local stdio calls are excluded because they have no verified hosted account identity.

Events use the account ID returned by authenticated token introspection and contain
only the tool name, client family, duration, outcome and fixed error category.
Arguments, outputs, asset URLs, prompts, bearer tokens and project contents are
excluded. Capture runs in the background, is bounded, and never retries a tool or
changes its result when analytics is unavailable. Existing Railway logs remain.
No session or agent-intent grouping is inferred from stateless requests.

Long-running style generation sends progress when the MCP request supplies a
progress token. Clients must request progress and reset their timeout on it;
a fixed client deadline can still end the call. After an uncertain generation,
inspect project/catalog state before retrying. For rendering, reuse the original
idempotency key and poll `get_release_render` until the job reaches a terminal
status; acceptance alone does not prove the package succeeded.

### Interrupted screenshot uploads

`upload_screenshots` reports each completed file with zero-based `sourceIndex`
and `fileIndex`, its original `sourceFilename`, stored `path`, and
`folderAssigned`. Folder assignment runs after uploads in chunks of up to 50
paths, rather than consuming one mutation per file.

An incomplete batch includes `recovery.phase`, the failed source/file indices,
and `recovery.nextStep`. Retry only the failed and remaining sources. If only
folder assignment failed, use `move_assets` on unassigned paths without
uploading again. A `pendingUpload` or `pendingOverwrite` means a write's outcome
needs checking before retrying. No signed upload URLs or source URLs are
returned in recovery diagnostics. Quota exhaustion (HTTP 402) is classified as
`payment_required` / `api_4xx` in tool telemetry.


### Independent phone-format layouts

`get_layout` includes `format_layouts` for sizes edited separately from the main phone layout. Editing `mobile` intentionally preserves those independent designs. To edit Duo Open, read the language and variant first, then call `transform_layout` with `formatId: "ios-duo-inner"` and operations (omit `layouts`). To return that size to the main design, call the same tool with `formatId`, `resetFormat: true`, no operations, and the fresh read receipt. `save_layout` also accepts the complete `formatLayouts` map: omit it to preserve existing overrides; `{}` resets all overrides. `list_export_formats` includes `ios.phone.duo-inner` and `ios.phone.duo-outer`; preset exports use the same saved format as the editor. Store-validated Fastlane exports retain the ten-image iOS limit.

## App Store creative editing

Product Page Header (`app_store_header`, 3840×1646) and Search Results Creative
(`app_store_search`, 1920×1280) use the same graphics tools as social designs.
Prepare/browse/apply styles, then read with `get_graphics_format` and save the
complete edited layout with `save_graphics_format`, passing the fresh read receipt.
Text, images, logos, device frames, backgrounds and positions remain editable;
the save returns the existing result-preview widget. Other formats are preserved.
All formats accept 1–10 unique screenshots. With a campaign brief, review the returned copy options and pass the chosen `copyAngle` when applying a style in chat.
These tools edit designs inside AppLaunchFlow, not published App Store listings.

## Support

[Contact AppLaunchFlow support](mailto:support@applaunchflow.com).
