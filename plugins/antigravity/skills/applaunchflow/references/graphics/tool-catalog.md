# graphics tool catalog

Generated from the registered hosted MCP schema. Do not edit by hand; run `npm run sync:claude-catalogs`.

This is a reference, not a script to execute in order. Read only the tool needed for the task. The host's actual tool/input schema takes precedence if versions differ. Never call a tool hidden by the host, and never copy synthetic IDs into a real request.

## prepare_social_graphics_styles

Prepares or reuses social, store and ad layouts. Returns catalogKey, galleryUrl and available copy options without saving a variant.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Legacy alias of projectId.",
      "type": "string",
      "format": "uuid"
    },
    "campaign": {
      "description": "Use the user's campaign goal and brief. Include the actual quote for Customer review.",
      "type": "object",
      "properties": {
        "goal": {
          "type": "string",
          "enum": [
            "App launch",
            "Feature announcement",
            "App update",
            "Customer review",
            "Promotion"
          ]
        },
        "brief": {
          "type": "string",
          "maxLength": 500
        }
      },
      "required": [
        "goal",
        "brief"
      ]
    },
    "selectedScreenshotPaths": {
      "minItems": 1,
      "maxItems": 10,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1
      },
      "description": "1-10 unique project-relative paths from list_source_screenshots, in story order."
    },
    "primaryFormat": {
      "description": "Format to preview first. Defaults to og.",
      "type": "string",
      "enum": [
        "og",
        "x_post",
        "instagram_story",
        "instagram_post",
        "x_header",
        "linkedin_banner",
        "play_store_feature",
        "app_store_event_card",
        "app_store_event_details",
        "app_store_header",
        "app_store_search",
        "ad_banner",
        "ad_mobile_banner",
        "ad_tablet_banner_720",
        "ad_tablet_banner_728",
        "ad_mrec",
        "ad_phone_portrait",
        "ad_phone_landscape",
        "ad_fullscreen_landscape",
        "ad_tablet_portrait",
        "ad_tablet_landscape"
      ]
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "selectedScreenshotPaths"
  ]
}
```

## browse_social_templates

Show the social picker, gallery URL and format specs. Supply generationId and catalogKey for personalized V1/V2 previews. Otherwise shows samples. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "format": {
      "description": "Which social format the gallery should preview first. Defaults to 'og'.",
      "type": "string",
      "enum": [
        "og",
        "x_post",
        "instagram_story",
        "instagram_post",
        "x_header",
        "linkedin_banner",
        "play_store_feature",
        "app_store_event_card",
        "app_store_event_details",
        "app_store_header",
        "app_store_search",
        "ad_banner",
        "ad_mobile_banner",
        "ad_tablet_banner_720",
        "ad_tablet_banner_728",
        "ad_mrec",
        "ad_phone_portrait",
        "ad_phone_landscape",
        "ad_fullscreen_landscape",
        "ad_tablet_portrait",
        "ad_tablet_landscape"
      ]
    },
    "templateIds": {
      "description": "Optional subset of social template ids to show.",
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "selectedTemplateId": {
      "description": "Optional template id to highlight in the gallery.",
      "type": "string"
    },
    "title": {
      "description": "Optional gallery heading, for example the project name.",
      "type": "string"
    },
    "generationId": {
      "description": "Legacy alias of projectId. Project UUID from prepare_social_graphics_styles. Provide together with catalogKey to show the real personalized previews.",
      "type": "string",
      "format": "uuid"
    },
    "catalogKey": {
      "description": "Catalog key from prepare_social_graphics_styles. Provide together with generationId.",
      "type": "string",
      "minLength": 1,
      "maxLength": 128
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  }
}
```

## apply_social_graphics_style

Saves a prepared style across all formats as a new variant. Returns the editor link.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Legacy alias of projectId.",
      "type": "string",
      "format": "uuid"
    },
    "catalogKey": {
      "type": "string",
      "minLength": 1,
      "maxLength": 128
    },
    "templateId": {
      "type": "string",
      "minLength": 1
    },
    "primaryFormat": {
      "description": "Format to show first in the editor. Defaults to og.",
      "type": "string",
      "enum": [
        "og",
        "x_post",
        "instagram_story",
        "instagram_post",
        "x_header",
        "linkedin_banner",
        "play_store_feature",
        "app_store_event_card",
        "app_store_event_details",
        "app_store_header",
        "app_store_search",
        "ad_banner",
        "ad_mobile_banner",
        "ad_tablet_banner_720",
        "ad_tablet_banner_728",
        "ad_mrec",
        "ad_phone_portrait",
        "ad_phone_landscape",
        "ad_fullscreen_landscape",
        "ad_tablet_portrait",
        "ad_tablet_landscape"
      ]
    },
    "copyAngle": {
      "description": "Use a direction from the prepared campaign copyOptions. Omit to keep the template copy.",
      "type": "string",
      "enum": [
        "benefit",
        "feature",
        "action"
      ]
    },
    "paletteMode": {
      "description": "Color palette variant. v1 is the original palette; v2 uses stronger color separation. Defaults to v1.",
      "type": "string",
      "enum": [
        "v1",
        "v2"
      ]
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "catalogKey",
    "templateId"
  ]
}
```

## get_graphics

Returns saved social-graphics layouts and variant metadata for one language, including primary format and available languages. Unsaved derived formats are absent. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Legacy alias of projectId.",
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "language": {
      "description": "Translation locale, e.g. pt-BR. Omit for source graphics.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16,
      "pattern": "^[a-z]{2,3}(-[A-Za-z]{2,4})?$"
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  }
}
```

## get_graphics_format

Read one format silently before editing. Use browserPreview:true for a private single-use link. This lookup does not display a widget. Returns the same-target editing receipt. Unsaved formats are derived from the primary format without persisting them.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Legacy alias of projectId.",
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "language": {
      "description": "Translation locale, e.g. pt-BR. Omit for source graphics.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16,
      "pattern": "^[a-z]{2,3}(-[A-Za-z]{2,4})?$"
    },
    "format": {
      "type": "string",
      "enum": [
        "og",
        "x_post",
        "instagram_story",
        "instagram_post",
        "x_header",
        "linkedin_banner",
        "play_store_feature",
        "app_store_event_card",
        "app_store_event_details",
        "app_store_header",
        "app_store_search",
        "ad_banner",
        "ad_mobile_banner",
        "ad_tablet_banner_720",
        "ad_tablet_banner_728",
        "ad_mrec",
        "ad_phone_portrait",
        "ad_phone_landscape",
        "ad_fullscreen_landscape",
        "ad_tablet_portrait",
        "ad_tablet_landscape"
      ]
    },
    "browserPreview": {
      "description": "For agents with a browser but no widget support. Returns a private one-use dashboard URL valid for five minutes. Do not combine with review:true.",
      "type": "boolean"
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "format"
  ],
  "additionalProperties": false
}
```

## save_graphics

Replace complete social graphics for one language. Whole-document save. Preserve unrelated formats and use a fresh read receipt for hosted edits.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Legacy alias of projectId.",
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "language": {
      "description": "Translation locale, e.g. pt-BR. Omit for source graphics.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16,
      "pattern": "^[a-z]{2,3}(-[A-Za-z]{2,4})?$"
    },
    "socialTemplateId": {
      "type": "string",
      "minLength": 1
    },
    "socialPrimaryFormat": {
      "type": "string",
      "enum": [
        "og",
        "x_post",
        "instagram_story",
        "instagram_post",
        "x_header",
        "linkedin_banner",
        "play_store_feature",
        "app_store_event_card",
        "app_store_event_details",
        "app_store_header",
        "app_store_search",
        "ad_banner",
        "ad_mobile_banner",
        "ad_tablet_banner_720",
        "ad_tablet_banner_728",
        "ad_mrec",
        "ad_phone_portrait",
        "ad_phone_landscape",
        "ad_fullscreen_landscape",
        "ad_tablet_portrait",
        "ad_tablet_landscape"
      ],
      "description": "The variant's default format (persisted)."
    },
    "graphics": {
      "minItems": 1,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "format": {
            "type": "string",
            "enum": [
              "og",
              "x_post",
              "instagram_story",
              "instagram_post",
              "x_header",
              "linkedin_banner",
              "play_store_feature",
              "app_store_event_card",
              "app_store_event_details",
              "app_store_header",
              "app_store_search",
              "ad_banner",
              "ad_mobile_banner",
              "ad_tablet_banner_720",
              "ad_tablet_banner_728",
              "ad_mrec",
              "ad_phone_portrait",
              "ad_phone_landscape",
              "ad_fullscreen_landscape",
              "ad_tablet_portrait",
              "ad_tablet_landscape"
            ]
          },
          "layout": {
            "type": "object",
            "description": "Complete Layout object for this format — the SAME shape screenshot layouts use, with exactly one entry in screens[] and canvasWidth/canvasHeight matching the format. Full field reference: applaunchflow://schema/layout."
          }
        },
        "required": [
          "format",
          "layout"
        ]
      }
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "socialTemplateId",
    "socialPrimaryFormat",
    "graphics"
  ]
}
```

## save_graphics_format

Save one complete graphics format for a variant and language. Use one screen at the authored canvas size. Hosted edits need a fresh same-format read receipt. Other formats are preserved.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Legacy alias of projectId.",
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "language": {
      "description": "Translation locale, e.g. pt-BR. Omit for source graphics.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16,
      "pattern": "^[a-z]{2,3}(-[A-Za-z]{2,4})?$"
    },
    "format": {
      "type": "string",
      "enum": [
        "og",
        "x_post",
        "instagram_story",
        "instagram_post",
        "x_header",
        "linkedin_banner",
        "play_store_feature",
        "app_store_event_card",
        "app_store_event_details",
        "app_store_header",
        "app_store_search",
        "ad_banner",
        "ad_mobile_banner",
        "ad_tablet_banner_720",
        "ad_tablet_banner_728",
        "ad_mrec",
        "ad_phone_portrait",
        "ad_phone_landscape",
        "ad_fullscreen_landscape",
        "ad_tablet_portrait",
        "ad_tablet_landscape"
      ]
    },
    "layout": {
      "type": "object",
      "description": "Complete Layout object for this one format — the SAME shape screenshot layouts use, with exactly one entry in screens[] and canvasWidth/canvasHeight matching the format. Full field reference: read the resource applaunchflow://schema/layout."
    },
    "readReceipt": {
      "description": "Hosted connector only: provide the readReceipt returned by the immediately preceding get_graphics_format call.",
      "type": "string"
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "format",
    "layout"
  ]
}
```

## transform_graphics

Applies layout operations across the selected social-graphics formats and languages. syncFrom recomposes target formats from the specified source and replaces their current layouts, including custom work. Changes are validated before saving.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Legacy alias of projectId.",
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "language": {
      "description": "Translation locale, e.g. pt-BR. Omit for source graphics.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16,
      "pattern": "^[a-z]{2,3}(-[A-Za-z]{2,4})?$"
    },
    "formats": {
      "description": "Without syncFrom: formats the operations edit (default: primary format). With syncFrom: list distinct destinations excluding the source. Omitting formats rebuilds ALL other formats.",
      "minItems": 1,
      "maxItems": 21,
      "type": "array",
      "items": {
        "type": "string",
        "enum": [
          "og",
          "x_post",
          "instagram_story",
          "instagram_post",
          "x_header",
          "linkedin_banner",
          "play_store_feature",
          "app_store_event_card",
          "app_store_event_details",
          "app_store_header",
          "app_store_search",
          "ad_banner",
          "ad_mobile_banner",
          "ad_tablet_banner_720",
          "ad_tablet_banner_728",
          "ad_mrec",
          "ad_phone_portrait",
          "ad_phone_landscape",
          "ad_fullscreen_landscape",
          "ad_tablet_portrait",
          "ad_tablet_landscape"
        ]
      }
    },
    "operations": {
      "description": "Layout operations; optional when syncFrom is set.",
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "update_node",
              "delete_node",
              "add_node",
              "reorder",
              "replace_color",
              "bring_to_front",
              "send_to_back"
            ],
            "description": "update_node merges changes. replace_color uses {find, replace} across matches. reorder uses changes.order with screen IDs in reading order or layer IDs back to front. Layer order spans all node types."
          },
          "target": {
            "type": "object",
            "properties": {
              "nodeType": {
                "type": "string",
                "description": "layout, screen, text, screenshot, illustration, magnifier, pill, badge, blob, rating, logo, emoji, header, panoramaBackground or backgroundImage."
              },
              "nodeId": {
                "description": "Omit to affect every matching node in the targeted screens.",
                "type": "string",
                "minLength": 1
              },
              "selector": {
                "description": "Optional. Target screens by id: 'screenId:<id>'. Do NOT use '#' prefix.",
                "type": "string",
                "pattern": "^(?:screen[_:]\\d+|screenId:\\S.*|all[_:](?:texts|headers))$"
              },
              "screens": {
                "description": "Zero-based screen indices. Defaults to all screens.",
                "anyOf": [
                  {
                    "type": "string",
                    "const": "all"
                  },
                  {
                    "minItems": 1,
                    "type": "array",
                    "items": {
                      "type": "integer",
                      "minimum": 0
                    }
                  }
                ]
              }
            },
            "required": [
              "nodeType"
            ],
            "additionalProperties": false
          },
          "changes": {
            "type": "object",
            "description": "Nested dot paths allowed. Null removes a field. Use project-relative asset paths, storagePath for backgrounds and model3D for new devices."
          },
          "platform": {
            "description": "Screenshot path override. Omit to replace both platforms and clear overrides.",
            "type": "string",
            "enum": [
              "ios",
              "android"
            ]
          }
        },
        "required": [
          "type",
          "target",
          "changes"
        ],
        "additionalProperties": false
      }
    },
    "syncFrom": {
      "description": "Source format for 'Sync to all formats'.",
      "type": "string",
      "enum": [
        "og",
        "x_post",
        "instagram_story",
        "instagram_post",
        "x_header",
        "linkedin_banner",
        "play_store_feature",
        "app_store_event_card",
        "app_store_event_details",
        "app_store_header",
        "app_store_search",
        "ad_banner",
        "ad_mobile_banner",
        "ad_tablet_banner_720",
        "ad_tablet_banner_728",
        "ad_mrec",
        "ad_phone_portrait",
        "ad_phone_landscape",
        "ad_fullscreen_landscape",
        "ad_tablet_portrait",
        "ad_tablet_landscape"
      ]
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  },
  "additionalProperties": false
}
```

## update_graphics_settings

Changes variant-wide graphics settings. primaryFormat changes the default format across languages. Platform switching updates device frames/models and single-store badges across saved formats and languages; on a single-platform project it also changes the project platform shared by the screenshot editor.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Legacy alias of projectId.",
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "primaryFormat": {
      "type": "string",
      "enum": [
        "og",
        "x_post",
        "instagram_story",
        "instagram_post",
        "x_header",
        "linkedin_banner",
        "play_store_feature",
        "app_store_event_card",
        "app_store_event_details",
        "app_store_header",
        "app_store_search",
        "ad_banner",
        "ad_mobile_banner",
        "ad_tablet_banner_720",
        "ad_tablet_banner_728",
        "ad_mrec",
        "ad_phone_portrait",
        "ad_phone_landscape",
        "ad_fullscreen_landscape",
        "ad_tablet_portrait",
        "ad_tablet_landscape"
      ]
    },
    "platform": {
      "type": "string",
      "enum": [
        "ios",
        "android"
      ]
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  }
}
```

## translate_graphics

Translate social graphics within plan limits. This can overwrite existing translations.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Legacy alias of projectId.",
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "description": "Variant to translate. Defaults to the active graphics variant.",
      "type": "string",
      "format": "uuid"
    },
    "targetLanguages": {
      "description": "Unique target languages.",
      "minItems": 1,
      "maxItems": 51,
      "type": "array",
      "items": {
        "type": "string",
        "enum": [
          "en",
          "en-GB",
          "en-AU",
          "en-CA",
          "es",
          "es-MX",
          "fr",
          "fr-CA",
          "de",
          "it",
          "pt",
          "pt-BR",
          "ja",
          "ko",
          "zh-CN",
          "zh-TW",
          "nl",
          "ru",
          "ar",
          "tr",
          "pl",
          "sv",
          "no",
          "da",
          "fi",
          "cs",
          "hi",
          "hu",
          "ro",
          "uk",
          "el",
          "he",
          "id",
          "ms",
          "th",
          "vi",
          "fil",
          "hr",
          "sk",
          "ca",
          "bn",
          "gu",
          "kn",
          "ml",
          "mr",
          "or",
          "pa",
          "sl",
          "ta",
          "te",
          "ur"
        ]
      }
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "targetLanguages"
  ]
}
```

## list_graphics_translations

Lists source and available translation languages for a social-graphics variant. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Legacy alias of projectId.",
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  }
}
```

## render_graphics

Render saved or derived graphics. Preview is free. Export uses the allowance and returns native files with short-lived download links. Saved layouts stay unchanged.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Legacy alias of projectId.",
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "formats": {
      "minItems": 1,
      "maxItems": 21,
      "type": "array",
      "items": {
        "type": "string",
        "enum": [
          "og",
          "x_post",
          "instagram_story",
          "instagram_post",
          "x_header",
          "linkedin_banner",
          "play_store_feature",
          "app_store_event_card",
          "app_store_event_details",
          "app_store_header",
          "app_store_search",
          "ad_banner",
          "ad_mobile_banner",
          "ad_tablet_banner_720",
          "ad_tablet_banner_728",
          "ad_mrec",
          "ad_phone_portrait",
          "ad_phone_landscape",
          "ad_fullscreen_landscape",
          "ad_tablet_portrait",
          "ad_tablet_landscape"
        ]
      }
    },
    "languages": {
      "description": "Saved graphics languages. Default: the source language.",
      "minItems": 1,
      "maxItems": 10,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 2,
        "maxLength": 16
      }
    },
    "platform": {
      "type": "string",
      "enum": [
        "ios",
        "android"
      ]
    },
    "mode": {
      "default": "preview",
      "type": "string",
      "enum": [
        "preview",
        "export"
      ]
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "formats"
  ]
}
```

## preview_graphics

Show the finished social or store graphic. Use review:true for a snapshot to inspect. Returns the same-target editing receipt. Unsaved formats are derived from the primary format without persisting them.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Legacy alias of projectId.",
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "language": {
      "description": "Translation locale, e.g. pt-BR. Omit for source graphics.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16,
      "pattern": "^[a-z]{2,3}(-[A-Za-z]{2,4})?$"
    },
    "format": {
      "type": "string",
      "enum": [
        "og",
        "x_post",
        "instagram_story",
        "instagram_post",
        "x_header",
        "linkedin_banner",
        "play_store_feature",
        "app_store_event_card",
        "app_store_event_details",
        "app_store_header",
        "app_store_search",
        "ad_banner",
        "ad_mobile_banner",
        "ad_tablet_banner_720",
        "ad_tablet_banner_728",
        "ad_mrec",
        "ad_phone_portrait",
        "ad_phone_landscape",
        "ad_fullscreen_landscape",
        "ad_tablet_portrait",
        "ad_tablet_landscape"
      ]
    },
    "review": {
      "description": "Set true for visual inspection in a widget host with app tool calls. The client shares one temporary PNG for this request. Provide the returned review object to view_review_snapshot.",
      "type": "boolean"
    },
    "projectId": {
      "description": "Project UUID.",
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "format"
  ],
  "additionalProperties": false
}
```
