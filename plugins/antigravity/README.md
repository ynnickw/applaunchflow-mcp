# AppLaunchFlow for Antigravity

Create and localize app store screenshots, design social graphics, and make
promo videos from the screenshots and recordings in your AppLaunchFlow
projects. The bundled `applaunchflow` skill guides you through project setup,
asset management, store listing copy, and keyword tracking.

## Install and connect

Install the plugin with the Antigravity CLI.

```bash
agy plugin install https://github.com/ynnickw/applaunchflow-mcp/tree/main/plugins/antigravity
agy plugin list
```

In the Antigravity App, open **Customizations → Installed**, select
**AppLaunchFlow**, and choose **Authenticate** for its MCP server. In the CLI,
open `/plugin`, expand AppLaunchFlow under **Installed**, and choose **Sign in**.
Sign in to your AppLaunchFlow account and review the access request in your
browser.

The plugin connects to `https://mcp.applaunchflow.com/mcp` over HTTPS using
OAuth with PKCE. It requires an AppLaunchFlow account. Generation and export
availability depend on your AppLaunchFlow plan and account allowances.

## Try a workflow

- List my AppLaunchFlow projects.
- Localize my existing App Store screenshots into German.
- Create a promo video from my app screenshots.

Pick a project before editing saved work. AppLaunchFlow uses your connected
account to store uploads, generated assets, and changes to designs. You can
disconnect from Antigravity's MCP settings.

[MCP setup and permissions](https://dashboard.applaunchflow.com/docs/mcp) ·
[Privacy policy](https://dashboard.applaunchflow.com/privacy) ·
[Terms](https://dashboard.applaunchflow.com/terms) ·
[Support](mailto:support@applaunchflow.com)
