# keywords tool catalog

Generated from the registered hosted MCP schema. Do not edit by hand; run `npm run sync:claude-catalogs`.

This is a reference, not a script to execute in order. Read only the tool needed for the task. The host's actual tool/input schema takes precedence if versions differ. Never call a tool hidden by the host, and never copy synthetic IDs into a real request.

## inspect_keywords

Lists tracked ASO keywords and ranks, lists tracked competitors, suggests new keywords or competitor apps, or retrieves rank time-series history for one tracked keyword. Read-only.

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
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    },
    "trackedKeywordId": {
      "type": "string",
      "format": "uuid"
    },
    "appId": {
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

Adds or removes tracked ASO keywords across storefronts or adds and removes tracked competitor apps for a project's store.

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
      "minItems": 1,
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 100
      }
    },
    "trackedKeywordIds": {
      "maxItems": 500,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid"
      }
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
    "countries": {
      "maxItems": 50,
      "type": "array",
      "items": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^[A-Za-z]{2}$"
          },
          {
            "type": "object",
            "properties": {
              "country": {
                "type": "string",
                "pattern": "^[A-Za-z]{2}$"
              },
              "lang": {
                "type": "string",
                "minLength": 2,
                "maxLength": 16
              }
            },
            "required": [
              "country",
              "lang"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "appId": {
      "type": "string",
      "minLength": 1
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
