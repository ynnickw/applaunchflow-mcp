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
- **Edit designs visually.** Open a private draft with `open_design`, change anything with `edit_design` and get an image back after every edit. Zoom into details, undo, fork alternatives and compare up to three with `preview_design`. Nothing changes in your project until `save_design`. [Editing guide](plugins/claude/skills/applaunchflow/references/editor.md)
- **Browse the whole editor catalog.** `editor_catalog` shows 3D devices, handheld poses, illustrations and effects as images and lists every field of each element.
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

The same one-command setup is available for Claude Code. It replaces a legacy
AppLaunchFlow entry when necessary, adds the hosted HTTP connector, and opens
OAuth sign-in:

```bash
npx -y applaunchflow connect claude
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

## Export allowance and Automation

API and MCP exports require an active Unlimited subscription. Unlimited includes **5 export jobs per month**, shared across all API keys, projects and MCP clients. One job includes its requested languages and device formats. Annual Pro also receives a monthly allowance. Editor exports keep their existing limits.

Add **Automation for €19/month on top of Unlimited** for unlimited API exports. Rate limits, job-size limits and AI generation credits still apply.

Use `await client.getApiUsage()` (requires `exports:read`) to check `used`, `remaining`, `unlimited` and `resetsAt`. The API returns HTTP 402 with code `api_export_quota_exhausted` when the monthly allowance is exhausted, and HTTP 403 with `api_pro_required` without Pro. Replaying the same idempotency key does not spend another export. Failed and canceled jobs restore their credit; an uncertain dispatch remains reserved until its outcome is known. Polling and downloads are included.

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
`list_media` for screenshots (kind source_screenshots) and clips (kind recordings), and
`generate_promo_video_motion` for prompt-driven keyframes. The tool returns a Video variant
and an editor link. Use `list_variants(contentType: "promoVideo")` to find migrated mockups,
then edit them with `open_design` and `edit_design` and check them with `review_promo_video` before
`export_promo_video`. The old Mockups tools were retired in 0.9.0.

### Local promo video review

Use `review_promo_video` for browser playback and frame strips. The widget renders the selected frames locally and automatically stores a private PNG for the requesting user. Pass the returned `review` object directly to `view_review_snapshot` to wait for the PNG. The image expires after 15 minutes. This requires unrestricted preview access, a host that runs MCP Apps and allows app tool calls, and the snapshot permission. No follow-up chat message is sent. A reference alone does not establish that frames were rendered.

Use `review_promo_video` with mode plan_motion to preview proposed changes on a saved variant. It returns an editable configuration. Apply the parts you want in a video draft with `edit_design`.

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

For App Store screenshots:

1. `list_media` with kind source_screenshots
2. `prepare_screenshot_styles` with 3-7 ordered paths
3. `browse_templates` with the returned generationId/catalogKey and requested deviceType displays the cached picker. Compare V1/V2, then confirm the choice; the picker creates the new variant and opens the editor.

`browse_templates` can reopen a prepared catalog, and `apply_screenshot_style`
remains available when an API client supplies a template id directly.

For social graphics:

1. `list_media` with kind source_screenshots
2. `prepare_social_graphics_styles` with 3-7 ordered paths
3. `browse_social_templates` with the returned generationId/catalogKey and primaryFormat as format displays the cached picker. The user chooses a template and palette there;
   the choice creates a variant with every format and opens the graphics editor.

`browse_social_templates` also reopens a prepared catalog, and
`apply_social_graphics_style` is for an API client or user that supplies a
template id directly. Agents do not call it after preparing styles.

The screenshot result includes phone, tablet, and desktop. The social result includes every supported social, store-listing, and mobile-ad format. New screenshot and social-graphics variants always go through their visual pickers so the user explicitly chooses the template and palette.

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
editor URL, plus dashboard-only steps (store authorization, app linking, icon artwork, website design
and publishing, dashboard export history, collaborators, API keys, billing) with a deep link for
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
has its own variants. Use `manage_variant` with action rename to relabel one
without switching it.
For an existing website draft, pass the inspected `updatedAt` as
`expectedUpdatedAt` when saving pages. Review and publish in Website Studio.

Recover screenshot API jobs with `inspect_jobs` kind list_renders. Use kind render
for the selected job's validation and download. Only `cancel_release_render`
can cancel a queued API job, with explicit confirmation before dispatch.
See the [agent workflow audit](docs/agent-workflows.md) for coverage and limitations.

### Screenshot previews

Call `preview_screenshot_set` to inspect one continuous low-resolution JPEG
directly in chat. The server renders up to ten screens in design order. Use
`screens` for a zero-based selection. Include both sides of a shared edge.
Keep the full layout in the request. When a job is pending, call the same tool
again with just `projectId` and `previewId`. Inspect the image before assessing
the result. Each new render uses the preview allowance. Identical results
can be reused privately for up to 24 hours. No design is saved or export credit
used. Use the export workflow for final files.

The tool takes `projectId` and one of the following inputs.

- Supply `layout` for a complete unsaved draft with project-relative asset paths.
- Supply `variantId` for a saved design, or omit both to inspect the active variant.

Include `language`, `device`, `platform` and `displaySize` as needed. For
example, use `"platform":"android","displaySize":"play-high"` for the Google
Play phone layout.

Drafts from `open_design` are rendered by `edit_design` and `preview_design`
through the same server renderer, for screenshots and social graphics alike.
The dashboard validates access and renders the image. `review_design` checks
the structure of a draft without rendering it.

The screenshot preview API keeps `clientPreview: true` for compatibility.
It normally returns a signed layout and selected indices. Add `serverPreview: true`
to request a private JPEG or poll with `previewId`. Use a new idempotency key for each request.
It never launches an export or returns rendered image URLs.

Plan and quota rejections (`VARIANT_LIMIT_REACHED`, `PROJECT_LIMIT_REACHED`,
`keyword_limit`, `competitor_limit`, translation gating, `api_export_quota_exhausted`,
`api_pro_required`) return `error.recovery` with `retryable: false`, guidance
and an `upgradeUrl`. Only HTTP 429 is marked retryable. Paid variant caps
(`VARIANT_CAP_REACHED`) return non-retryable guidance without an upgrade URL.

Other tools in this area:

- Store listing text: `get_store_listing` and `manage_store_listing`. Action
  update merges only the fields passed and enforces store character limits.
  `translate_content` translates listings, screenshots, graphics and videos.
- Keywords: `inspect_keywords` reads tracked terms, competitors, suggestions and
  history. `manage_keywords` resolves the store and app from the project's
  linked app.
- Variants: `manage_variant` creates, duplicates, renames, activates and deletes.
  Action create makes an empty variant. The first variant of a content type
  becomes active automatically. Later variants start inactive. The saved variant
  limit per project and content type is 2 on Free and 30 on Unlimited or an
  active Launch Pass. Action set_active refuses empty variants and delete needs
  `confirm: true`.
- `create_project` accepts `appStore` (Apple id or apps.apple.com URL) to import
  name, category, description and icon and link the app.
- Every tool takes the project as `projectId`.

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
reference content. The dashboard repo runs the opposite check
(`npm run check:mcp-editor-reference` there), so a dashboard contract change is
flagged before the MCP is resynced.

### Dashboard dependencies by release

**0.32.0** reduces the catalog from 121 tools in 0.31.0 to 73, of which agents see 69. Designs are edited in private drafts, and the separate read, save and transform tools are gone. Deploy the dashboard first, then the `screenshot-preview` renderer, then this package. `find_social_proof` needs `/api/v1/store/proof`. Google fonts, connected artwork and review cards in previews need the new renderer. `generate_illustration` uses the existing illustration endpoint and its plan allowance. Store badges in draft previews still need the dashboard and the renderer to accept the bundled badge images. Until then the MCP leaves the badges out of the image and says so.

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

```bash
npm ci
npm run dev
```

Run `npm test` before publishing or deploying. See
[`docs/openai-submission.md`](docs/openai-submission.md) for the final OpenAI
submission checklist and manual test cases.

## Showing results in chat

Keep lookups, edits and preparation silent. Show the final screenshot set or
graphic with `preview_design`. When comparing drafts, show the labeled images
together. Share one editor link with a brief description. For new videos, check
`inspect_jobs` with kind `promo_generation` only while pending. Once ready, show
`browse_promo_concepts` with the project ID, candidate key and any approved
replacement target. Let the user choose once.

## Embedded project and asset lists

Use `list_projects` and `list_media` for background lookups. They return data
without opening a widget. Use `preview_screenshot_set` or `preview_design` when
the user needs a gallery. Edits return images directly.

Resolve project names silently and clarify ambiguous matches in text. Use the
visual browsers only on explicit request. `browse_projects` shows a compact list with app icons, explicit project selection,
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
app-only `list_assets` tool. No upload is triggered by merely opening the list.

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
idempotency key and poll `inspect_jobs` kind render until the job reaches a terminal
status; acceptance alone does not prove the package succeeded.

### Interrupted screenshot uploads

`upload_screenshots` reports each completed file with zero-based `sourceIndex`
and `fileIndex`, its original `sourceFilename`, stored `path`, and
`folderAssigned`. Folder assignment runs after uploads in chunks of up to 50
paths, rather than consuming one mutation per file.

An incomplete batch includes `recovery.phase`, the failed source/file indices,
and `recovery.nextStep`. Retry only the failed and remaining sources. If only
folder assignment failed, use `manage_asset_folder` action move on unassigned paths without
uploading again. A `pendingUpload` or `pendingOverwrite` means a write's outcome
needs checking before retrying. No signed upload URLs or source URLs are
returned in recovery diagnostics. Quota exhaustion (HTTP 402) is classified as
`payment_required` / `api_4xx` in tool telemetry.


### Independent phone-format layouts

Open a single size with `open_design` and its `format`, for example `ios-duo-inner`. The first draft is derived from the main phone design. Once saved, the size is independent and later changes to the main design do not touch it. `sync_design` with action reset_format makes it follow the main design again. `list_export_formats` includes `ios.phone.duo-inner` and `ios.phone.duo-outer`; preset exports use the same saved format as the editor. Store-validated Fastlane exports retain the ten-image iOS limit.

## App Store creative editing

Product Page Header (`app_store_header`, 3840×1646) and Search Results Creative
(`app_store_search`, 1920×1280) use the same graphics tools as social designs.
Prepare/browse/apply styles, then open the format with `open_design` and edit it
with `edit_design`. Text, images, logos, device frames, backgrounds and positions
remain editable, and saving one format leaves the others unchanged.
Header preparation accepts 1–7 screenshots; other formats require 3–7.
These tools edit designs inside AppLaunchFlow, not published App Store listings.

## Support

[Contact AppLaunchFlow support](mailto:support@applaunchflow.com).
