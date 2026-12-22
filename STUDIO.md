# Iterative design editing

Open a variant with `open_design` and the exact project, variant and language. Select one device or independent phone format for screenshots, one format for graphics, or a video. An empty variant opens as a blank canvas. `source` starts from a blank canvas, a template or gallery composition, your own layout or another draft instead.

Keep the returned `projectId`, `sessionId` and `revision`. Each immutable revision is private to the user and project and expires after 24 hours. The size limit is 512 KiB. Use `inspect_design` with zero-based screens and a node ID to retrieve only the elements needed. Set detail to `document` only when required.

An example batch for `edit_design` follows. Add the revision fields and substitute the actual element ID.

```json
{
  "operations": [
    { "action": "set_headline", "screen": 0, "text": "Forecast at a glance", "autoFit": true },
    { "action": "move_by", "screen": 0, "nodeId": "phone0", "dy": 32 }
  ],
  "preview": "affected"
}
```

A batch creates one revision. Use `dryRun` to calculate without writing. Text fitting estimates one or two lines. Use `style_text` for mixed emphasis. Alignment and distribution use position anchors in canvas units. Fit devices with measured display bounds. Dot paths such as `model3D.rotationY` change one nested value, objects are merged and null removes a field. Missing ids and defaults are filled in, and warnings name fields without effect.

The default preview covers edited panels and conservatively includes the set for overflowing elements. Up to ten panels render at once. For pending jobs, poll `preview_screenshot_set` with the project ID and preview ID. If a revision exists and its preview fails, retry just the preview. Compare up to three revisions with `preview_design`. Supply the earlier revision first and the later one in `compare`. The JPEG and gallery use the same render. Never invent image links. Use `zoom` to enlarge one band of the design. Use `review_design` for structural feedback and inspect the actual image before judging the result. Video sessions support scene and theme patches. Video stills require a saved configuration.

Select an earlier or later revision with history set to `undo` or `redo`. Set `fork` to branch on purpose. Editing an earlier revision branches by itself and keeps the original sequence. With authorization, send `save_design` the revision and its exact target. Saving returns a new session to continue with. On a conflict open the target again with the draft as `source`. Screenshots have an atomic database version check. Graphics and video recheck content before the existing save call. Keep exports separate and use the existing format, quota and idempotency checks.

## Revising a headline and checking previews

Use `headlineNodeIds` in the outline to identify a stacked title. Omit `nodeId` on `set_headline` to edit the group. Give one line per node with explicit newlines to control breaks, or pass a single phrase for an estimated split. Specify `nodeId` to edit one line. Inspect the JPEG before saving.

Check `complete` and each comparison item's `imageIndex` before comparing images. A pending or failed item has no image. Resume pending work with `preview_screenshot_set` and only `projectId` and `previewId`. For `asset_unavailable`, inspect the reported zero-based screen and element. Keep the draft revision and retry only the preview after correcting the asset.

For a read-only connection use `list_variants`, `get_layout` and `preview_screenshot_set`. Reconnect with authoring permissions for drafts and saves. If an authoring connection lacks `open_design`, refresh the host tool list.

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
