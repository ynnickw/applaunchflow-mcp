# ASO tools

## get_aso_overview

Start here for ASO work. Views: 'insights' (cached app fit analysis for the published or prelaunch app), 'access' (enabled, disabled or unknown for this project), 'coverage' (countries by store, keyword slots left and competitor limits), 'visibility' (primary-market visibility and tracked count), 'setup' (starter keywords the app already ranks for) and 'groups' (saved keyword groups or competitor sets, by scope). Never starts an analysis. Insights and setup default to US.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "view": {
      "default": "insights",
      "type": "string",
      "enum": [
        "insights",
        "access",
        "coverage",
        "visibility",
        "setup",
        "groups"
      ]
    },
    "storeProvider": {
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "lang": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "scope": {
      "type": "string",
      "enum": [
        "keywords",
        "app_store",
        "google_play"
      ]
    },
    "limit": {
      "default": 25,
      "type": "integer",
      "minimum": 1,
      "maximum": 200
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0
    }
  },
  "required": [
    "projectId"
  ]
}
```

## analyze_app_fit

Use only after approval. Starts a quota-limited background analysis for a published app or prelaunch listing. Check cached insights for progress and results. Set refresh only for an explicitly requested rerun. Respect canRefreshAt.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "storeProvider": {
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "lang": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "refresh": {
      "type": "boolean"
    }
  },
  "required": [
    "projectId",
    "country"
  ],
  "additionalProperties": false
}
```

## update_aso_group

Owner only. Create a saved set of up to 500 keyword phrases or 50 tracked competitor IDs for one store. Delete by exact group ID from saved groups. Does not change tracking.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "scope": {
      "type": "string",
      "enum": [
        "keywords",
        "app_store",
        "google_play"
      ]
    },
    "action": {
      "type": "string",
      "enum": [
        "create",
        "delete"
      ]
    },
    "id": {
      "type": "string",
      "format": "uuid"
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 60
    },
    "members": {
      "minItems": 1,
      "maxItems": 500,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 400
      }
    }
  },
  "required": [
    "projectId",
    "scope",
    "action"
  ],
  "additionalProperties": false
}
```

## list_keywords

Review tracked keywords by market. Filter movers, declines, top 10 or missing observations. Compact pages include tracked IDs, rank, rank status, popularity, difficulty, opportunity and 7-day changes. Use detail=full for SERP and historical evidence. Filter by q and score thresholds, then sort before paging. Thresholds exclude unknown scores. App relevance is added when you sort or filter by it, which needs a country. The summary covers the selected country and language.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "description": "Two-letter ISO storefront country code, e.g. us, de, gb, jp.",
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "lang": {
      "description": "Storefront language such as en-US or de-DE. A two-letter code uses the market region.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "minRelevance": {
      "type": "number",
      "minimum": 0,
      "maximum": 100
    },
    "minPopularity": {
      "type": "number",
      "minimum": 0,
      "maximum": 100
    },
    "maxDifficulty": {
      "type": "number",
      "minimum": 0,
      "maximum": 100
    },
    "q": {
      "description": "Case-insensitive keyword substring.",
      "type": "string",
      "minLength": 1,
      "maxLength": 100
    },
    "sort": {
      "type": "string",
      "enum": [
        "keyword",
        "rank",
        "delta7d",
        "delta30d",
        "relevance",
        "difficulty",
        "popularity",
        "opportunity",
        "observedAt"
      ]
    },
    "dir": {
      "type": "string",
      "enum": [
        "asc",
        "desc"
      ]
    },
    "view": {
      "default": "all",
      "type": "string",
      "enum": [
        "all",
        "movers",
        "declines",
        "top_10",
        "unobserved"
      ]
    },
    "limit": {
      "default": 25,
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0
    },
    "detail": {
      "default": "compact",
      "type": "string",
      "enum": [
        "compact",
        "full"
      ]
    }
  },
  "required": [
    "projectId"
  ]
}
```

## update_keywords

Atomically adds, removes, and/or cross-store mirrors tracked keywords. Supports multi-market additions (keywords x countries <= 250), removal by removeKeywordIds or keyword text (unscoped text matches all stores and markets), and mirroring between app_store and google_play. Do not add and remove the same term in one store together.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "addKeywords": {
      "description": "Over 50 terms requires one store, one market and no removals or mirrors.",
      "maxItems": 250,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 100
      }
    },
    "storeProvider": {
      "description": "Sets the store for additions and removals. Defaults to the primary store for additions and all stores for removals.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "storeProviders": {
      "description": "Select stores instead of storeProvider. Use each store once.",
      "minItems": 1,
      "maxItems": 2,
      "type": "array",
      "items": {
        "type": "string",
        "enum": [
          "app_store",
          "google_play"
        ]
      }
    },
    "country": {
      "description": "Two-letter ISO storefront country code, e.g. us, de, gb, jp.",
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "lang": {
      "description": "Storefront language such as en-US or de-DE. A two-letter code uses the market region.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "countries": {
      "description": "Markets instead of country and lang (keywords x countries <= 250).",
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "country": {
            "type": "string",
            "pattern": "^[A-Za-z]{2}$",
            "description": "Two-letter ISO country code, e.g. us, de."
          },
          "lang": {
            "type": "string",
            "minLength": 2,
            "maxLength": 16,
            "description": "BCP-47 storefront language, e.g. en-US, de-DE."
          }
        },
        "required": [
          "country",
          "lang"
        ],
        "additionalProperties": false
      }
    },
    "appId": {
      "description": "For additions only. Must match the linked app. Use tracked IDs to scope removals.",
      "type": "string",
      "minLength": 1
    },
    "removeKeywordIds": {
      "description": "Tracked keyword row UUIDs to stop tracking.",
      "maxItems": 500,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid"
      }
    },
    "removeKeywords": {
      "description": "Keyword strings to stop tracking (scoped by store, countries and language when provided. Unscoped text matches every tracked market and store).",
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 100
      }
    },
    "removeCountries": {
      "description": "Restrict removals to these countries, including explicit IDs.",
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "pattern": "^[A-Za-z]{2}$"
      }
    },
    "mirrors": {
      "description": "Mirror every market from one store to the other. For one market use addKeywords instead.",
      "maxItems": 2,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "from": {
            "type": "string",
            "enum": [
              "app_store",
              "google_play"
            ]
          },
          "to": {
            "type": "string",
            "enum": [
              "app_store",
              "google_play"
            ]
          }
        },
        "required": [
          "from",
          "to"
        ],
        "additionalProperties": false
      }
    }
  },
  "required": [
    "projectId"
  ],
  "additionalProperties": false
}
```

## get_keyword_history

Returns rank history, latest archived SERP snapshot, and top-10 turnover for one tracked keyword (or a competitor appId). History depth depends on plan (30 days Free, 365 days on Pro and Growth). Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "trackedKeywordId": {
      "type": "string",
      "format": "uuid",
      "description": "Tracked keyword row UUID from list_keywords."
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "appId": {
      "description": "Optional competitor app ID to inspect its rank history for this keyword.",
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "view": {
      "description": "full (default: rank series + latest SERP + supports competitor appId), positions (rank points only without SERP), or turnover (top-10 churn).",
      "type": "string",
      "enum": [
        "full",
        "positions",
        "turnover"
      ]
    },
    "limit": {
      "default": 10,
      "description": "Apps from the latest results, best rank first.",
      "type": "integer",
      "minimum": 1,
      "maximum": 250
    },
    "detail": {
      "default": "compact",
      "description": "Full adds artwork URLs and every raw field.",
      "type": "string",
      "enum": [
        "compact",
        "full"
      ]
    }
  },
  "required": [
    "projectId",
    "trackedKeywordId"
  ]
}
```

## research_keywords

Research keywords by store, country and language. Modes: 'discover' (ideas scored for this app, by segment), 'ranked' (terms an app already ranks for), 'gap' (terms competitors rank for), 'inspect' (one keyword: scores, difficulty tiers, top apps, related terms), 'relevance' (app fit for up to 200 terms), 'scores' (up to 20 terms), 'suggest', 'typeahead', 'markets' (compare storefronts) and 'translate'. Compact inspect returns the first five apps. Discover filters by score, q and sort before paging.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "minRelevance": {
      "type": "number",
      "minimum": 0,
      "maximum": 100
    },
    "minPopularity": {
      "type": "number",
      "minimum": 0,
      "maximum": 100
    },
    "maxDifficulty": {
      "type": "number",
      "minimum": 0,
      "maximum": 100
    },
    "segment": {
      "description": "Discover only. Filter after app-specific scoring.",
      "type": "string",
      "enum": [
        "all",
        "quick_win",
        "protect",
        "possible_match",
        "research"
      ]
    },
    "sort": {
      "description": "Ranked or discover. Observation date only for ranked.",
      "type": "string",
      "enum": [
        "keyword",
        "relevance",
        "difficulty",
        "popularity",
        "opportunity",
        "rank",
        "observedAt"
      ]
    },
    "dir": {
      "type": "string",
      "enum": [
        "asc",
        "desc"
      ]
    },
    "detail": {
      "default": "compact",
      "type": "string",
      "enum": [
        "compact",
        "full"
      ]
    },
    "mode": {
      "type": "string",
      "enum": [
        "inspect",
        "discover",
        "relevance",
        "suggest",
        "gap",
        "ranked",
        "scores",
        "typeahead",
        "markets",
        "translate"
      ]
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "description": "Two-letter ISO storefront country code, e.g. us, de, gb, jp.",
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "lang": {
      "description": "Storefront language such as en-US or de-DE. A two-letter code uses the market region.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "keyword": {
      "description": "Required for mode 'inspect'.",
      "type": "string",
      "minLength": 1,
      "maxLength": 100
    },
    "keywords": {
      "description": "Required for relevance (max 200), mode 'scores' (max 20) and 'translate' (max 50).",
      "minItems": 1,
      "maxItems": 200,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 100
      }
    },
    "excludeKeywords": {
      "description": "For mode 'suggest': additional keywords to exclude.",
      "maxItems": 400,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 100
      }
    },
    "focus": {
      "description": "For mode 'discover': focus seed phrase to expand around.",
      "type": "string",
      "minLength": 1,
      "maxLength": 100
    },
    "q": {
      "description": "Required for typeahead. Optional keyword filter for discover and ranked.",
      "type": "string",
      "minLength": 1,
      "maxLength": 100
    },
    "appId": {
      "description": "For mode 'ranked': reverse-lookup any competitor app ID (omit for project's app).",
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "fromLang": {
      "description": "For mode 'translate': source BCP-47 language (defaults to 'en-US').",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 200
    },
    "offset": {
      "type": "integer",
      "minimum": 0
    },
    "includeAppDetails": {
      "description": "For mode 'inspect': set false to defer app metadata hydration on SERP rows (defaults to true).",
      "type": "boolean"
    }
  },
  "required": [
    "projectId",
    "mode"
  ]
}
```

## get_keyword_shortlist

Read saved Listing Plan targets. Filter by store, country and language before paging. Omit storeProvider for all stores. Use nextOffset to continue.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "storeProvider": {
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "description": "Two-letter ISO storefront country code, e.g. us, de, gb, jp.",
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "lang": {
      "description": "Storefront language such as en-US or de-DE. A two-letter code uses the market region.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "limit": {
      "default": 25,
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0
    }
  },
  "required": [
    "projectId"
  ],
  "additionalProperties": false
}
```

## update_keyword_shortlist

Saves or removes a keyword in the project's persistent Listing Plan shortlist.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "action": {
      "type": "string",
      "enum": [
        "save",
        "remove"
      ]
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "lang": {
      "description": "Storefront language such as en-US or de-DE. A two-letter code uses the market region.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "keyword": {
      "type": "string",
      "minLength": 1,
      "maxLength": 100
    },
    "source": {
      "description": "For action 'save': defaults to 'manual'.",
      "type": "string",
      "enum": [
        "discover",
        "gap",
        "ranked",
        "ai",
        "listing",
        "manual"
      ]
    },
    "popularity": {
      "anyOf": [
        {
          "type": "integer",
          "minimum": 0,
          "maximum": 100
        },
        {
          "type": "null"
        }
      ]
    },
    "difficulty": {
      "anyOf": [
        {
          "type": "integer",
          "minimum": 0,
          "maximum": 100
        },
        {
          "type": "null"
        }
      ]
    },
    "opportunity": {
      "anyOf": [
        {
          "type": "integer",
          "minimum": 0,
          "maximum": 100
        },
        {
          "type": "null"
        }
      ]
    },
    "position": {
      "anyOf": [
        {
          "type": "integer",
          "exclusiveMinimum": 0
        },
        {
          "type": "null"
        }
      ]
    }
  },
  "required": [
    "projectId",
    "action",
    "country",
    "keyword"
  ],
  "additionalProperties": false
}
```

## get_competitors

Inspect competitors. Views: 'tracked' (current tracked competitors + limit), 'suggested' (candidates from SERP overlap & niche peers), or 'ratings' (7/30/90-day rating & review growth curves with version markers). Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "view": {
      "default": "tracked",
      "type": "string",
      "enum": [
        "tracked",
        "suggested",
        "ratings"
      ]
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "description": "Two-letter ISO storefront country code, e.g. us, de, gb, jp.",
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "days": {
      "description": "For view 'ratings': lookback window in days (7, 30, or 90; defaults to 30).",
      "anyOf": [
        {
          "type": "string",
          "enum": [
            "7",
            "30",
            "90"
          ]
        },
        {
          "type": "number",
          "const": 7
        },
        {
          "type": "number",
          "const": 30
        },
        {
          "type": "number",
          "const": 90
        }
      ]
    },
    "limit": {
      "default": 10,
      "description": "Suggested apps per page.",
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0
    },
    "detail": {
      "default": "compact",
      "description": "Full adds artwork URLs and every raw field.",
      "type": "string",
      "enum": [
        "compact",
        "full"
      ]
    }
  },
  "required": [
    "projectId"
  ]
}
```

## update_competitors

Adds, removes, or replaces tracked competitor app IDs for a project and store (subject to plan limits).

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "action": {
      "type": "string",
      "enum": [
        "add",
        "remove",
        "replace"
      ]
    },
    "appIds": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 255
      }
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    }
  },
  "required": [
    "projectId",
    "action",
    "appIds"
  ],
  "additionalProperties": false
}
```

## research_apps

Research apps. Views: 'signals' (compare appIds by ratings, downloads and update evidence), 'catalog' (search app catalog by q), 'niche' (related niche apps from phrases), 'rising' (7d/30d movers by keyword rank gains, rating growth, or chart moves), 'charts' (Top Free/Paid/Grossing by country & genre), 'developer' (publisher portfolio + cross-store links for appId), 'chart_history' (chart rank history for appId). Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "view": {
      "type": "string",
      "enum": [
        "catalog",
        "niche",
        "rising",
        "charts",
        "developer",
        "chart_history",
        "signals"
      ]
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "description": "Two-letter ISO storefront country code, e.g. us, de, gb, jp.",
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "lang": {
      "description": "Storefront language such as en-US or de-DE. A two-letter code uses the market region.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "appIds": {
      "description": "Required for signals. Fetch store reach, ratings, downloads and update evidence where available.",
      "minItems": 1,
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "maxLength": 150,
        "pattern": "^[\\w.]+$"
      }
    },
    "q": {
      "description": "Required for view 'catalog'.",
      "type": "string",
      "minLength": 2,
      "maxLength": 100
    },
    "phrases": {
      "description": "Comma-separated niche phrases (required for 'rising', optional for 'niche').",
      "type": "string",
      "maxLength": 600
    },
    "preferred": {
      "description": "Optional preferred phrases for 'niche'.",
      "type": "string",
      "maxLength": 600
    },
    "metric": {
      "description": "For view 'rising': momentum metric — 'keywords' (rank gains), 'audience' (ratings/review growth), or 'charts' (chart climbs). Defaults to 'keywords'.",
      "type": "string",
      "enum": [
        "keywords",
        "audience",
        "charts"
      ]
    },
    "days": {
      "description": "Lookback window for 'rising' or 'chart_history'.",
      "anyOf": [
        {
          "type": "string",
          "enum": [
            "7",
            "30"
          ]
        },
        {
          "type": "number",
          "const": 7
        },
        {
          "type": "number",
          "const": 30
        }
      ]
    },
    "chart": {
      "description": "Chart type for 'charts', 'rising', or 'chart_history'.",
      "type": "string",
      "enum": [
        "top_free",
        "top_paid",
        "top_grossing"
      ]
    },
    "genre": {
      "description": "Store category/genre ID.",
      "type": "string",
      "minLength": 1,
      "maxLength": 40
    },
    "appId": {
      "description": "Required for 'developer' and 'chart_history'.",
      "type": "string",
      "minLength": 1,
      "maxLength": 150
    },
    "limit": {
      "default": 20,
      "description": "Apps per page.",
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0
    },
    "detail": {
      "default": "compact",
      "description": "Full adds artwork URLs and every raw field.",
      "type": "string",
      "enum": [
        "compact",
        "full"
      ]
    }
  },
  "required": [
    "projectId",
    "view"
  ]
}
```

## inspect_store_listing

Inspect live storefront metadata and listing change history. Views: 'live_markets' (published text for all tracked markets), 'coverage' (live storefront snapshot and optional published comparison), 'history' (historical title, subtitle, description, icon and screenshot versions for own app or any competitor appId). Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "view": {
      "default": "coverage",
      "type": "string",
      "enum": [
        "coverage",
        "history",
        "live_markets"
      ]
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "description": "Two-letter ISO storefront country code, e.g. us, de, gb, jp.",
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "lang": {
      "description": "Storefront language such as en-US or de-DE. A two-letter code uses the market region.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "appId": {
      "description": "For view 'history': inspect a competitor app ID (omit for project's app).",
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "includeComparison": {
      "description": "For view 'coverage': compare against published App Store Connect metadata.",
      "type": "boolean"
    }
  },
  "required": [
    "projectId"
  ]
}
```

## get_keyword_history

Returns rank history, latest archived SERP snapshot, and top-10 turnover for one tracked keyword (or a competitor appId). History depth depends on plan (30 days Free, 365 days on Pro and Growth). Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "trackedKeywordId": {
      "type": "string",
      "format": "uuid",
      "description": "Tracked keyword row UUID from list_keywords."
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "appId": {
      "description": "Optional competitor app ID to inspect its rank history for this keyword.",
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "view": {
      "description": "full (default: rank series + latest SERP + supports competitor appId), positions (rank points only without SERP), or turnover (top-10 churn).",
      "type": "string",
      "enum": [
        "full",
        "positions",
        "turnover"
      ]
    },
    "limit": {
      "default": 10,
      "description": "Apps from the latest results, best rank first.",
      "type": "integer",
      "minimum": 1,
      "maximum": 250
    },
    "detail": {
      "default": "compact",
      "description": "Full adds artwork URLs and every raw field.",
      "type": "string",
      "enum": [
        "compact",
        "full"
      ]
    }
  },
  "required": [
    "projectId",
    "trackedKeywordId"
  ]
}
```

## revise_store_listing

Two-step listing optimization: action 'preview' proposes keyword-targeted metadata edits and returns a signed token without modifying saved copy. Targets must be tracked in this market and not yet covered by the draft (omit keywords to pick the best ones); action 'save' commits that token as a new forked asoCopy variant (preserving the active variant).

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "action": {
      "type": "string",
      "enum": [
        "preview",
        "save"
      ]
    },
    "variantId": {
      "description": "Required for action 'preview': source asoCopy variant ID.",
      "type": "string",
      "format": "uuid"
    },
    "storeProvider": {
      "description": "Required for action 'preview'.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "description": "Two-letter ISO storefront country code, e.g. us, de, gb, jp.",
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "language": {
      "description": "Required for action 'preview', e.g. en-US.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "keywords": {
      "description": "Optional target keywords to weave into the proposed revision.",
      "minItems": 1,
      "maxItems": 5,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200
      }
    },
    "keywordField": {
      "description": "Optional reviewed App Store keyword field on save only.",
      "type": "string",
      "maxLength": 100
    },
    "token": {
      "description": "Required for action 'save': signed token returned by action 'preview'.",
      "type": "string",
      "minLength": 1,
      "maxLength": 32000
    }
  },
  "required": [
    "projectId",
    "action"
  ],
  "additionalProperties": false
}
```

## get_aso_impact

Inspect ASO impact. Views: 'release_impact' (App Store or recorded Google Play releases, defaulting to the project's primary store), 'listing_update' (tracked ranks around live copy changes) or 'store_performance' (owner-only App Store Connect and Google Play traffic, download and install reports). Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "lang": {
      "description": "For listing_update, compare tracked ranks before and after the latest live copy change, plus recent competitor edits.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "view": {
      "default": "release_impact",
      "type": "string",
      "enum": [
        "release_impact",
        "store_performance",
        "listing_update"
      ]
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "description": "Two-letter country code, or 'worldwide' for store_performance.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "limit": {
      "description": "Keyword rows per listing_update page, default 25.",
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "offset": {
      "description": "First keyword row for listing_update.",
      "type": "integer",
      "minimum": 0
    },
    "version": {
      "description": "For release_impact, a numeric App Store version or a recorded Play release name.",
      "type": "string",
      "minLength": 1,
      "maxLength": 50
    },
    "source": {
      "description": "For view 'store_performance': traffic source filter.",
      "type": "string",
      "enum": [
        "all",
        "search",
        "browse",
        "referrals"
      ]
    },
    "end": {
      "description": "For view 'store_performance': end date YYYY-MM-DD.",
      "type": "string",
      "maxLength": 20
    },
    "detail": {
      "default": "compact",
      "description": "For store_performance, compact totals include reported-day counts. Full adds daily values.",
      "type": "string",
      "enum": [
        "compact",
        "full"
      ]
    },
    "length": {
      "description": "For view 'store_performance': window length in days.",
      "anyOf": [
        {
          "type": "number",
          "const": 28
        },
        {
          "type": "number",
          "const": 90
        },
        {
          "type": "number",
          "const": 365
        }
      ]
    }
  },
  "required": [
    "projectId"
  ]
}
```

## get_keyword_alerts

Returns rank-change alert settings (enabled, threshold, notifyTop10, rankWindow, competitorAlerts, weeklyDigest). Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    }
  },
  "required": [
    "projectId"
  ]
}
```

## update_keyword_alerts

Updates shared rank alerts and digest preferences across BOTH stores. Omitted threshold and top-10 preferences are preserved.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (get_project shows primaryStoreProvider), else app_store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "enabled": {
      "type": "boolean"
    },
    "threshold": {
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "notifyTop10": {
      "type": "boolean"
    },
    "rankWindow": {
      "anyOf": [
        {
          "type": "integer",
          "minimum": 1,
          "maximum": 1000
        },
        {
          "type": "null"
        }
      ]
    },
    "competitorAlerts": {
      "type": "boolean"
    },
    "weeklyDigest": {
      "type": "boolean"
    }
  },
  "required": [
    "projectId",
    "enabled"
  ],
  "additionalProperties": false
}
```

## show_aso_view

Shows the user one small card with the result of ASO work. Call it once per answer, after the research, never per lookup. Views: 'keywords' lists the keywords you picked, in your order, with scores and ranks (set competitors to compare ranks, provide one keyword to show its details). 'listing' compares new store text with the published text. 'impact' shows what changed after a release. The card shows the numbers, so use your reply to explain them. Read-only. Returns what is on screen, not the data.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "view": {
      "type": "string",
      "enum": [
        "keywords",
        "listing",
        "impact"
      ]
    },
    "storeProvider": {
      "description": "Defaults to the project's primary store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "description": "Defaults to the busiest tracked market. Omit for worldwide impact with US release dates.",
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "lang": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "title": {
      "description": "Short heading, such as 'Keywords to target'.",
      "type": "string",
      "minLength": 1,
      "maxLength": 60
    },
    "keywords": {
      "description": "For 'keywords'. Best first, usually 5 to 10.",
      "minItems": 1,
      "maxItems": 25,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 100
      }
    },
    "competitors": {
      "description": "For 'keywords'. Compare up to three rivals, even for a single keyword.",
      "type": "boolean"
    },
    "listing": {
      "description": "For 'listing'. Only the fields you changed.",
      "type": "object",
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "subtitle": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200,
          "description": "Google Play short description."
        },
        "keywords": {
          "type": "string",
          "minLength": 1,
          "maxLength": 400,
          "description": "App Store keyword field."
        },
        "description": {
          "type": "string",
          "minLength": 1,
          "maxLength": 4000
        }
      }
    },
    "version": {
      "description": "For 'impact'. Defaults to the latest release.",
      "type": "string",
      "minLength": 1,
      "maxLength": 50
    }
  },
  "required": [
    "projectId",
    "view"
  ]
}
```
