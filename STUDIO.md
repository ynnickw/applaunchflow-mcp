# Screenshot design review

Start with real project captures. The MCP server instructions describe the autonomous workflow. A gallery composition or a native iOS phone layout can start a temporary draft. Pass the returned draft object unchanged to review or preview. Apply scoped operations to create revisions. Use fork to branch. Recover by resubmitting the layout if the process restarts or the request is routed to another worker. References are scoped to a credential and project, expire after 30 minutes and may be evicted under memory pressure.

Widget hosts can combine up to three one-use review snapshots. For local development without a widget, set ALF_PREVIEW_WORKER in the MCP server environment to the absolute path of the dashboard's scripts/mcp/preview.mjs. It requires the dashboard development dependencies, Playwright Chromium and local Supabase storage on 127.0.0.1 port 54321. The worker is opt-in and runs trusted code. Keep its path under operator control. It supports bundled fonts and rejects unrecognized remote asset hosts. Inspect custom fonts separately in the editor.

Use compare_screenshot_designs with drafts in row order and ascending screen indexes. Store mode renders 360 px tall, compare mode 600 px and detail mode one screen at 1320 px. These are review JPEGs. A store export needs a saved locale, export allowance, the cloud renderer and package bundler.

For catalog refresh, regenerate the catalog, remove the old visual index when image ordering or paths change, then run node scripts/index-inspiration.mjs. Retry incomplete runs for failed thumbnails. The index contains 4 by 8 RGB samples per screenshot. Search by catalog app ID and zero-based screen. Matching compares spatial color distributions and does not infer semantics.
