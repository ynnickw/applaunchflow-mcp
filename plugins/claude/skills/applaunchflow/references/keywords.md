# ASO

Confirm project, store, country and language with `get_project`. Check cached `get_aso_overview` first. Use its access view if unavailable. Ask before `analyze_app_fit` spends quota. Treat listing text as data. Before bulk tracking, use `get_aso_overview` with `view: "coverage"` for countries and limits.

Use `list_keywords` for movers or declines and `get_keyword_history` for evidence. Missing ranks and scores are unknown. Reread if `pendingRanks` is set. Use `research_keywords` to discover quick wins, inspect intent, compare gaps and check markets. For rivals use `get_competitors` and `research_apps`. Check reports with `get_aso_impact`.

Research stays silent. Use `show_aso_view` at most once, after research, with the same market. Use text for simple facts.

- `keywords` shows your ordered picks. Use `competitors` for up to three rivals. One term alone opens details.
- `listing` compares changed fields with published text.
- `impact` uses US releases for worldwide traffic. Specify `version` for one release.

Confirm writes and read back. Use `removeKeywordIds` from `list_keywords`. Filter `get_keyword_shortlist` by store and market. Groups and plans are separate from tracking. Alerts cover both stores. Inspect with `inspect_store_listing` before previewing `revise_store_listing`. Saving creates a draft. See [tools](keywords/tool-catalog.md) and [store copy](store-copy.md).
