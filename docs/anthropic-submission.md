# Anthropic submission pack

Use this file to complete Anthropic's submission portals. Do not accept new
directory terms or compliance attestations until the publisher has reviewed
them.

## Claude Code and Cowork plugin

- **Repository:** `https://github.com/ynnickw/applaunchflow-mcp`
- **Path within repository:** `plugins/claude` for the directory package
- **Homepage:** `https://dashboard.applaunchflow.com/docs/mcp`
- **Name:** AppLaunchFlow
- **Description:** Create and edit app-store screenshots, social graphics,
  and AI or device-only videos from your app screenshots. The
  plugin connects Claude Code and Cowork to AppLaunchFlow's hosted OAuth MCP
  server, with browser-based visual pickers for design decisions.
- **Example use cases:**
  1. Turn uploaded iOS or Android screenshots into a personalized app-store
     screenshot set and choose the visual direction in a browser picker.
  2. Generate coordinated social graphics for every supported format and edit individual
     formats conversationally.
  3. Compare three promo-video concepts, select one, and continue editing it in
     the AppLaunchFlow dashboard.
  4. Create animated device-only videos for phones, tablets, and laptops and refine their motion,
     timing, overlays, and audio.
- **Plugin manifest:** `plugins/claude/.claude-plugin/plugin.json`
- **Bundled MCP configuration:** `plugins/claude/.mcp.json`

Validate before submission with `claude plugin validate plugins/claude --strict`.

## Connector directory listing

## Listing

- **Name:** AppLaunchFlow
- **Slug:** `applaunchflow`
- **Tagline:** Create launch visuals from your app screenshots
- **Description:** AppLaunchFlow turns uploaded app screenshots into polished launch assets directly from Claude. Create and edit App Store and Google Play screenshot sets, generate social graphics in six common formats, compare and select promo-video concepts, and create device-only videos. AppLaunchFlow opens visual pickers in the browser whenever a design choice needs human review. Access is scoped to the connected AppLaunchFlow account through OAuth 2.1 with PKCE. With separate permission, inspect store data, publish listings, reply publicly, manage Apple experiments and release signed app builds after confirmation.
- **Categories:** Design; Productivity; Sales and marketing
- **Company:** Yannick Westermann Labs
- **Website:** `https://www.applaunchflow.com`
- **MCP server URL:** `https://mcp.applaunchflow.com/mcp`
- **Documentation:** `https://dashboard.applaunchflow.com/docs/mcp`
- **Privacy policy:** `https://dashboard.applaunchflow.com/privacy`
- **Terms:** `https://dashboard.applaunchflow.com/terms`
- **Support email:** `support@applaunchflow.com`
- **Icon:** `../../applaunchflow/public/favicon.png` (885 x 885 PNG)
- **Authentication:** OAuth 2.1 authorization code flow with PKCE, dynamic client registration, refresh-token rotation, and revocation.
- **Allowed link origin:** `https://dashboard.applaunchflow.com`

## Use cases

1. Turn 3-10 uploaded iOS or Android app screenshots into a new personalized app-store screenshot variant, using a browser picker to choose the final visual direction.
2. Generate a coordinated social-graphics set across OG image, X post, Instagram Story, Play Store feature graphic, X header, and LinkedIn banner formats, then edit individual formats conversationally.
3. Generate three promo-video concepts from project screenshots, let the user compare and select one, and continue editing the chosen video in the dashboard.
4. Create animated device-only videos for phones, tablets, and laptops and refine camera motion, timing, overlays, and audio through Claude.

## Data handling summary

- Project data and generated assets remain scoped to the authenticated AppLaunchFlow user.
- OAuth access and refresh tokens are never stored in plaintext; only hashes and short non-secret prefixes are persisted.
- Authorization codes expire after 10 minutes, access tokens after 1 hour, and rotating refresh tokens after 30 days unless revoked earlier.
- Tool responses do not include plaintext credentials, token hashes, database diagnostics, or unrelated customer data.
- Review credentials must belong to a dedicated synthetic-data account with no MFA, email confirmation, SMS confirmation, or private-network dependency.

## Submission gates

- [ ] Submit from a Claude Team or Enterprise organization as an Owner/Primary Owner or a role with Directory management access.
- [ ] Create an isolated reviewer account with representative synthetic screenshots, social graphics, and capacity for AI and device-only videos.
- [ ] Verify the reviewer can complete OAuth without MFA or an emailed one-time code.
- [ ] Run the complete hosted-tool smoke suite using the reviewer account.
- [ ] Review and explicitly approve Anthropic's current Software Directory Policy, Software Directory Terms, security-testing authorization, and all seven portal compliance acknowledgments.
- [ ] Submit through the Claude.ai organization-admin connector portal.

## Review notes

- All tools provide explicit titles, structured output schemas, and centralized `readOnlyHint`, `destructiveHint`, `idempotentHint`, and `openWorldHint` annotations.
- Store tools contact Apple and Google. Applying a change can publish external content or release a build to users. The apply tool is annotated as destructive and open-world.
- Destructive tools are explicitly annotated, and the connector instructions require confirmation before deletion, clearing, or irreversible replacement.
- Design edits happen in private drafts. A save names the exact target and is refused if the saved design changed after the draft was opened.

## Store management update for MCP 0.18.0

Notify reviewers of the expanded external actions and OAuth permissions. The hosted endpoint is unchanged. The project owner connects Apple or Google in the dashboard. Store credentials stay there.

- `inspect_store` needs `stores:read` to read app versions, builds, reviews and linked store state.
- `prepare_store_change` and `apply_store_change` additionally need `stores:write`. Show the exact app and audience and request confirmation before applying. Changes include public replies, replacing listings, deleting Apple assets or pages and releasing builds.
- Signed builds pass through private storage. Approval and upload URLs expire in ten minutes. Staged files are removed after processing, with a one-day lifecycle rule for abandoned uploads.
- Reviewer test on a synthetic project — check connection status, verify missing permissions require reconnection, and preview a draft without applying it. Never use a production release to test approval.
