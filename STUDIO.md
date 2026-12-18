# Screenshot design review

Start with real project captures. The MCP server instructions describe the autonomous workflow. A gallery composition or a native iOS phone layout can start a temporary draft. Pass the returned draft object unchanged to review or preview. Apply scoped operations to create revisions. Use fork to branch. Recover by resubmitting the layout if the process restarts or the request is routed to another worker. References are scoped to a credential and project, expire after 30 minutes and may be evicted under memory pressure.

Widget hosts can combine up to three one-use review snapshots. For local development without a widget, set ALF_PREVIEW_WORKER in the MCP server environment to the absolute path of the dashboard's scripts/mcp/preview.mjs. It requires the dashboard development dependencies, Playwright Chromium and local Supabase storage on 127.0.0.1 port 54321. The worker is opt-in and runs trusted code. Keep its path under operator control. It supports bundled fonts and rejects unrecognized remote asset hosts. Inspect custom fonts separately in the editor.

Use compare_screenshot_designs with drafts in row order and ascending screen indexes. Store mode renders 360 px tall, compare mode 600 px and detail mode one screen at 1320 px. These are review JPEGs. A store export needs a saved locale, export allowance, the cloud renderer and package bundler.

## Inspiration search

Use a catalog app ID with a zero-based screen. The default `balanced` search combines product and screen similarity. `purpose` uses app category, title and the average of the whole set. `design` compares full-frame grayscale CLIP embeddings (80%) and spatial edge density (20%), with additional boosts for shared styles and reviewed device treatment. Contrast and text can still affect similarity. The search returns the strongest screen per app first. `matchedScreen` is absent for product-only matches.

Text search uses curated English and German terms in `scripts/inspiration-intents.json` to look up precomputed CLIP affinities. These are relative estimates. Other words use the existing category, tag and lexical search. Reviewed device examples cover a selection of specific screens. Check image hashes in the tests whenever the catalog changes. Revisit moved images and remove obsolete examples.

### Refresh locally

Run these commands from the MCP repo with Node dependencies and uv installed. Only the offline builder needs Python and model weights. It caches public Apple thumbnails and checksum-verified OpenAI CLIP ViT-B/32 weights under `~/.cache/alf-inspiration`. Keep the catalog and generated index in sync.

```sh
npm run sync:inspiration
node scripts/index-inspiration.mjs
uv venv --python 3.12 ~/.cache/alf-inspiration/venv
source ~/.cache/alf-inspiration/venv/bin/activate
uv pip install torch==2.8.0 torchvision==0.23.0 open_clip_torch==3.2.0 numpy==2.2.6 pillow==11.3.0
python scripts/embed-inspiration.py
python scripts/evaluate-inspiration.py
npm test
```

To include the original baseline, pass a path to the previous 4×8 RGB index for the same catalog as the evaluation script's first argument. Each cover retrieves the five nearest other apps by best screen, before ranking boosts or quantization. Category agreement and mean Jaccard overlap of style tags excluding dark mode and gradients are proxies. Inspect retrieved images separately. For catalog fd735ba2d967, category agreement and style overlap were 17.46% and .323 for RGB, 15.66% and .320 for edges, 44.07% and .389 for CLIP, and 43.81% and .392 for CLIP plus edges.
