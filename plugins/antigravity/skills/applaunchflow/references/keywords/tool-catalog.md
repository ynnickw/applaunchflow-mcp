# keywords tool catalog

Generated from the registered hosted MCP schema. Do not edit by hand; run `npm run sync:claude-catalogs`.

This is a reference, not a script to execute in order. Read only the tool needed for the task. The host's actual tool/input schema takes precedence if versions differ. Never call a tool hidden by the host, and never copy synthetic IDs into a real request.

## inspect_keywords

Read App Store and Google Play keyword research. Choose view (* = required):
- tracked: Returns tracked keywords, ranks, changes, difficulty/traffic estimates, sparkline data, competitor positions, summary metrics and plan limits. trackedKeywords includes row IDs across stores and countries. Fields: projectId*, storeProvider.
- competitors: Lists the competitor apps currently tracked for a project and store, including available limit metadata. Fields: projectId*, storeProvider.
- suggest_keywords: Returns AI-assisted keyword ideas based on project metadata, excluding terms already tracked in the selected store. Does not start tracking suggestions. Fields: projectId*, storeProvider.
- suggest_competitors: Returns candidate competitor apps for a project and selected store. Does not add competitors to tracking. Fields: projectId*, storeProvider.
- history: Returns rank history for one tracked keyword, optionally for a specified competitor app. Available history is limited by plan: up to thirty days on Free and up to 365 days on Unlimited. Fields: trackedKeywordId*, appId.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "view": {
      "type": "string",
      "enum": [
        "tracked",
        "competitors",
        "suggest_keywords",
        "suggest_competitors",
        "history"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "storeProvider": {
      "description": "Which store. Defaults to the project's primary store (its linked app; get_project shows primaryStoreProvider), else the App Store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "trackedKeywordId": {
      "description": "The tracked-keyword row id (from view tracked). Not the keyword string.",
      "type": "string",
      "format": "uuid"
    },
    "appId": {
      "description": "Optional store app id to compute history for. Defaults to the tracked keyword's app.",
      "type": "string",
      "minLength": 1
    }
  },
  "required": [
    "view"
  ],
  "additionalProperties": false
}
```

## manage_keywords

Change which keywords and competitor apps are tracked. Choose action (* = required):
- add_keywords: Adds keyword tracking for the requested stores/countries. Store and app identity resolve from project metadata unless overridden. Each keyword-country pair counts against the keyword limit; an oversized batch is rejected in full. Projects without a linked app can track terms but have no own-app rank. Rankings arrive asynchronously. Fields: projectId*, keywords*, storeProvider, country, lang, countries, appId.
- remove_keywords: Removes selected tracked keywords and permanently deletes their rank history. Selection supports row IDs or text with optional store/country scope. Unscoped text matches every store and country. Unknown IDs reject the batch without deleting anything. Fields: projectId*, keywords, trackedKeywordIds, storeProvider, countries.
- add_competitors: Adds the specified competitor apps to a project's keyword tracking for one store, subject to plan limits. Repeated additions of the same app are idempotent. Fields: projectId*, appIds*, storeProvider.
- remove_competitors: Removes specified competitor apps from a project's tracking in one store. Unknown app IDs are reported without changing tracking. Fields: projectId*, appIds*, storeProvider.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "add_keywords",
        "remove_keywords",
        "add_competitors",
        "remove_competitors"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "keywords": {
      "description": "Keyword strings to track. Normalized server-side.",
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "storeProvider": {
      "description": "add_keywords, add_competitors, remove_competitors: Which store. Defaults to the project's primary store (its linked app; get_project shows primaryStoreProvider), else the App Store. remove_keywords: Only remove keyword text in this store.",
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "country": {
      "description": "Single storefront country. Defaults to \"us\". Ignored when countries is given.",
      "type": "string",
      "pattern": "^[A-Za-z]{2}$"
    },
    "lang": {
      "description": "Language for the single country. Defaults to \"en-US\".",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "countries": {
      "description": "add_keywords: Track every keyword in each of these storefronts (keywords × countries ≤ 250). remove_keywords: Only remove keyword text in these countries.",
      "type": "array",
      "items": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "country": {
                "type": "string",
                "pattern": "^[A-Za-z]{2}$",
                "description": "ISO country code, e.g. us, de."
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
          },
          {
            "type": "string",
            "pattern": "^[A-Za-z]{2}$"
          }
        ]
      }
    },
    "appId": {
      "description": "Rarely needed: the linked store app id. Must match the project's linked app; omit to use it.",
      "type": "string",
      "minLength": 1
    },
    "trackedKeywordIds": {
      "maxItems": 500,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid"
      }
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
    }
  },
  "required": [
    "action",
    "projectId"
  ],
  "additionalProperties": false
}
```
