# screenshots tool catalog

Generated from the registered hosted MCP schema. Do not edit by hand; run `npm run sync:claude-catalogs`.

This is a reference, not a script to execute in order. Read only the tool needed for the task. The host's actual tool/input schema takes precedence if versions differ. Never call a tool hidden by the host, and never copy synthetic IDs into a real request.

## editor_catalog

Browses 3D devices, calibrated handheld poses, Widescreen TV, vector elements, curated illustrations, social proof modes, spotlights, artwork effects, visual contact sheets, or per-node editor options. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "mode": {
      "type": "string",
      "enum": [
        "browse",
        "preview",
        "options"
      ]
    },
    "section": {
      "type": "string"
    },
    "family": {
      "type": "string"
    },
    "appearance": {
      "type": "string"
    },
    "orientation": {
      "type": "string"
    },
    "category": {
      "type": "string"
    },
    "search": {
      "type": "string"
    },
    "offset": {
      "type": "integer",
      "minimum": 0
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "sheet": {
      "type": "string"
    },
    "handheldVariant": {
      "type": "string"
    },
    "nodeType": {
      "type": "string"
    },
    "include": {
      "type": "array",
      "items": {
        "type": "string"
      }
    }
  },
  "required": [
    "mode"
  ],
  "additionalProperties": false
}
```

## prepare_screenshot_styles

Generates or reuses personalized screenshot-layout candidates for every phone, tablet and desktop template. Returns a catalogKey, templateIds and galleryUrl for cached V1/V2 picker display. Matching app context and source paths reuse cached candidates. Preparation does not create a variant or open a picker.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "selectedScreenshotPaths": {
      "minItems": 3,
      "maxItems": 7,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1
      },
      "description": "3-7 unique project-relative paths from list_source_screenshots, in the desired story order."
    },
    "deviceType": {
      "description": "Initial preview device. All three device layouts are prepared regardless. Defaults to phone.",
      "type": "string",
      "enum": [
        "phone",
        "tablet",
        "desktop"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "selectedScreenshotPaths"
  ]
}
```

## browse_templates

Displays the cached screenshot-style picker and returns its gallery URL for a device and optional template subset. A project plus prepared catalogKey enables personalized V1/V2 previews; without a catalog it provides static discovery. This read never generates options, applies a style or creates a variant.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "deviceType": {
      "description": "Which preview device the gallery should show first.",
      "type": "string",
      "enum": [
        "phone",
        "tablet",
        "desktop"
      ]
    },
    "templateIds": {
      "description": "Optional subset of template ids to show in the gallery.",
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
    "catalogKey": {
      "description": "Catalog key from prepare_screenshot_styles. Provide together with generationId.",
      "type": "string",
      "minLength": 1,
      "maxLength": 128
    },
    "projectId": {
      "type": "string",
      "format": "uuid"
    }
  }
}
```

## apply_screenshot_style

Creates a new screenshot variant from a prepared personalized catalog and the specified template/palette selection. Reuses cached candidate layouts without another generation and returns the editor link. Existing variants are preserved.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "catalogKey": {
      "type": "string",
      "minLength": 1,
      "maxLength": 128
    },
    "templateId": {
      "type": "string",
      "minLength": 1
    },
    "deviceType": {
      "description": "Device to show first in the editor. Defaults to phone.",
      "type": "string",
      "enum": [
        "phone",
        "tablet",
        "desktop"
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

## list_translations

Lists available language translations and source-language metadata for screenshot layouts or social graphics variants. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "target": {
      "default": "screenshots",
      "type": "string",
      "enum": [
        "screenshots",
        "graphics"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "projectId"
  ],
  "additionalProperties": false
}
```

## translate_content

Translates screenshot layouts, social graphics, promo videos, or store listing copy into target languages using AI while preserving layout structure. Subject to translation allowances.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "target": {
      "type": "string",
      "enum": [
        "screenshots",
        "graphics",
        "video",
        "store_listing"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "targetLanguages": {
      "minItems": 1,
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 2,
        "maxLength": 35
      }
    },
    "layouts": {
      "type": "array",
      "items": {
        "type": "string",
        "enum": [
          "mobile",
          "tablet",
          "desktop"
        ]
      }
    },
    "targetStore": {
      "type": "string",
      "enum": [
        "app_store",
        "google_play"
      ]
    }
  },
  "required": [
    "target",
    "projectId",
    "targetLanguages"
  ],
  "additionalProperties": false
}
```

## sync_design

Re-syncs translated screenshot layouts from source, maps locale-specific screenshot folders onto localized layouts, updates social graphics primary format and iOS/Android platform, or syncs one social graphics format across other formats.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "sync_layout",
        "apply_locale_screenshots",
        "update_graphics_settings",
        "sync_graphics_formats"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "language": {
      "type": "string",
      "minLength": 1
    },
    "fillMissingImages": {
      "type": "boolean"
    },
    "translateChangedText": {
      "type": "boolean"
    },
    "languages": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "deviceType": {
      "type": "string",
      "enum": [
        "mobile",
        "tablet",
        "desktop",
        "watch"
      ]
    },
    "platform": {
      "type": "string",
      "enum": [
        "ios",
        "android"
      ]
    },
    "localeFolders": {
      "type": "object",
      "additionalProperties": {
        "type": "string"
      }
    },
    "screenshotPathsByLanguage": {
      "type": "object",
      "additionalProperties": {
        "type": "array",
        "items": {
          "type": "string"
        }
      }
    },
    "screenshotPaths": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "preview": {
      "type": "boolean"
    },
    "primaryFormat": {
      "type": "string"
    },
    "syncFrom": {
      "type": "string"
    },
    "formats": {
      "type": "array",
      "items": {
        "type": "string"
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

## preview_screenshot_set

Render a stitched low-resolution JPEG directly in chat for visual revisions, including panoramas and overflowing devices. Saved variant, draft or layout. Up to ten screens in design order. Includes a preview gallery in compatible clients. No save or export credit required. Subject to preview limits. If pending, call again with only projectId and previewId.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "draft": {
      "type": "object",
      "properties": {
        "draftId": {
          "type": "string",
          "format": "uuid"
        },
        "revision": {
          "type": "integer",
          "exclusiveMinimum": 0
        }
      },
      "required": [
        "draftId",
        "revision"
      ],
      "additionalProperties": false
    },
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "description": "Saved screenshot variant. Omit for the active variant or when supplying a draft.",
      "type": "string",
      "format": "uuid"
    },
    "language": {
      "description": "Defaults to the project's source language.",
      "type": "string",
      "minLength": 1,
      "maxLength": 40
    },
    "platform": {
      "description": "For saved designs, choose the store platform to inspect its primary size. Omit for the authored canvas.",
      "type": "string",
      "enum": [
        "ios",
        "android"
      ]
    },
    "device": {
      "type": "string",
      "enum": [
        "phone",
        "tablet",
        "desktop"
      ]
    },
    "displaySize": {
      "description": "Optional store size override. Drafts otherwise keep their own canvas.",
      "type": "string",
      "enum": [
        "11",
        "13",
        "6.9",
        "6.5",
        "6.3",
        "6.1",
        "duo-inner",
        "duo-outer",
        "12.9",
        "10.5",
        "play-high",
        "preview"
      ]
    },
    "screens": {
      "description": "Distinct zero-based indices. Defaults to the first ten. Include neighbors to check shared edges.",
      "minItems": 1,
      "maxItems": 10,
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 0
      }
    },
    "layout": {
      "description": "Complete unsaved draft with project-relative assets or {composition: inputs} from compose_screenshot_layout for any gallery target. Preserve neighboring screens for panoramas and overflow. Omit for saved designs.",
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "template": {
              "type": "string",
              "minLength": 1
            },
            "platform": {
              "type": "string",
              "enum": [
                "ios",
                "android",
                "both"
              ]
            },
            "canvasWidth": {
              "type": "integer",
              "exclusiveMinimum": 0
            },
            "canvasHeight": {
              "type": "integer",
              "exclusiveMinimum": 0
            },
            "backgroundColor": {
              "type": "string",
              "minLength": 1
            },
            "screens": {
              "minItems": 1,
              "type": "array",
              "items": {
                "type": "object"
              }
            }
          },
          "required": [
            "template",
            "platform",
            "canvasWidth",
            "canvasHeight",
            "backgroundColor",
            "screens"
          ]
        },
        {
          "type": "object",
          "properties": {
            "composition": {
              "type": "object",
              "description": "Gallery composition object (same schema as compose_screenshot_layout)."
            }
          },
          "required": [
            "composition"
          ],
          "additionalProperties": false
        }
      ]
    },
    "previewId": {
      "description": "Resume a pending render for this project.",
      "type": "string",
      "pattern": "^[a-f0-9]{64}$"
    }
  },
  "required": [
    "projectId"
  ],
  "additionalProperties": false
}
```

## view_review_snapshot

Returns the PNG from an edit or promo video widget. Supports waiting for an explicit review of screenshots, social graphics or video frames rendered in the client. Only the uploading user can retrieve it. The first successful read deletes the PNG immediately. Unread snapshots expire after fifteen minutes. Does not modify a design.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "snapshotId": {
      "type": "string",
      "format": "uuid"
    },
    "waitForVideo": {
      "type": "boolean"
    },
    "waitForPreview": {
      "type": "boolean"
    }
  },
  "required": [
    "projectId",
    "snapshotId"
  ],
  "additionalProperties": false
}
```

## list_export_formats

Lists screenshot export formats, device families, platforms, authored dimensions and available resolution presets. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {}
}
```

## render_screenshots

Starts a render of saved screenshot translations for the active or specified variant. Supports preset or custom dimensions, independent phone-format layouts and at most ten screens per validated iOS package. Uses API export allowance. Plan or quota rejections include a dashboard link for manual export. Repeated requests with the same idempotencyKey reuse the original request.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "formats": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "resolutions": {
      "type": "object",
      "additionalProperties": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "preset": {
                "type": "string",
                "enum": [
                  "play-high",
                  "preview"
                ]
              }
            },
            "required": [
              "preset"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "width": {
                "type": "integer",
                "minimum": 320,
                "maximum": 8192
              },
              "height": {
                "type": "integer",
                "minimum": 320,
                "maximum": 8192
              }
            },
            "required": [
              "width",
              "height"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "languages": {
      "type": "array",
      "items": {
        "type": "string",
        "pattern": "^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$"
      }
    },
    "idempotencyKey": {
      "type": "string",
      "minLength": 8,
      "maxLength": 128
    }
  },
  "required": [
    "projectId",
    "formats",
    "languages",
    "idempotencyKey"
  ]
}
```

## inspect_jobs

Lists screenshot release render jobs, polls a release render with optional waitSeconds, checks promo video candidate generation status, or retrieves a promo video export download URL. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "kind": {
      "type": "string",
      "enum": [
        "list_renders",
        "render",
        "promo_generation",
        "promo_export"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "renderId": {
      "type": "string",
      "format": "uuid"
    },
    "generationJobId": {
      "type": "string"
    },
    "replaceVariantId": {
      "type": "string",
      "format": "uuid"
    },
    "exportId": {
      "type": "string",
      "format": "uuid"
    },
    "waitSeconds": {
      "type": "integer",
      "minimum": 0,
      "maximum": 45
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "cursor": {
      "type": "string",
      "minLength": 1
    }
  },
  "required": [
    "kind"
  ],
  "additionalProperties": false
}
```

## cancel_release_render

Cancel a specific queued screenshot API export before dispatch, only on explicit request. Dispatched jobs cannot be cancelled.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "renderId": {
      "type": "string",
      "format": "uuid"
    },
    "confirm": {
      "type": "boolean",
      "const": true,
      "description": "The user requested cancellation of this exact job."
    },
    "idempotencyKey": {
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "description": "Unique to this cancellation. Reuse on retries."
    }
  },
  "required": [
    "renderId",
    "confirm",
    "idempotencyKey"
  ]
}
```

## compose_screenshot_layout

Create an unsaved dashboard Layout for iOS or Android phone, tablet (iPad), desktop or a specific formatId. Use templateId + sources for a dashboard template, layout for a native draft, or direction + panels for a gallery composition. Optional operations edit the draft before saving. {} lists dashboard templates and gallery directions, direction alone returns the phone reference brief. Use dashboard 3d_devices and model3D for framed phones, tablets and desktops. Use spotlights_and_effects for measured UI details. Classic frames in copied drafts are upgraded. For a screen backdrop use backgroundImage on the screen. For a continuous scene use panoramaBackground with screenIds. Keep movable subjects separate. No rendering, upload, save or export.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "direction": {
      "type": "string",
      "minLength": 1,
      "maxLength": 100,
      "description": "Use the ID from the gallery directions returned by {}."
    },
    "panels": {
      "minItems": 1,
      "maxItems": 10,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "panel": {
            "type": "integer",
            "minimum": 1,
            "maximum": 5,
            "description": "One-based panel number from the direction brief. Array order sets output order."
          },
          "sources": {
            "description": "Project-relative capture paths for this target in device order, including detached spotlights.",
            "maxItems": 2,
            "type": "array",
            "items": {
              "type": "string",
              "maxLength": 1024
            }
          },
          "copy": {
            "description": "One string per text block, in brief order. Use newline characters for deliberate line breaks.",
            "maxItems": 8,
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1,
              "maxLength": 500
            }
          },
          "titleScale": {
            "description": "Scale this panel's title text after checking fit, e.g. 0.9 for 10% smaller. Defaults to 1.",
            "type": "number",
            "minimum": 0.7,
            "maximum": 1.15
          },
          "artwork": {
            "description": "Map the brief's named artwork slots to project illustration paths, sharedPath, annotationId or curatedElementId from the dashboard.",
            "type": "object",
            "propertyNames": {
              "type": "string",
              "pattern": "^[a-z][a-z0-9-]*$"
            },
            "additionalProperties": {
              "anyOf": [
                {
                  "type": "string",
                  "maxLength": 1024
                },
                {
                  "type": "object",
                  "properties": {
                    "sharedPath": {
                      "type": "string",
                      "maxLength": 1024,
                      "description": "storagePath from list_illustrations source shared"
                    },
                    "primaryColor": {
                      "type": "string",
                      "pattern": "^#[0-9a-fA-F]{6}$"
                    }
                  },
                  "required": [
                    "sharedPath"
                  ],
                  "additionalProperties": false
                },
                {
                  "type": "object",
                  "properties": {
                    "annotationId": {
                      "type": "string",
                      "minLength": 1
                    },
                    "primaryColor": {
                      "type": "string",
                      "pattern": "^#[0-9a-fA-F]{6}$"
                    }
                  },
                  "required": [
                    "annotationId"
                  ],
                  "additionalProperties": false
                },
                {
                  "type": "object",
                  "properties": {
                    "curatedElementId": {
                      "type": "string",
                      "minLength": 1
                    },
                    "primaryColor": {
                      "type": "string",
                      "pattern": "^#[0-9a-fA-F]{6}$"
                    }
                  },
                  "required": [
                    "curatedElementId"
                  ],
                  "additionalProperties": false
                }
              ]
            }
          },
          "focus": {
            "description": "For spotlight panels only. Normalized top-left x,y and width,height measured on the source capture.",
            "type": "object",
            "properties": {
              "x": {
                "type": "number",
                "minimum": 0,
                "exclusiveMaximum": 1
              },
              "y": {
                "type": "number",
                "minimum": 0,
                "exclusiveMaximum": 1
              },
              "width": {
                "type": "number",
                "exclusiveMinimum": 0,
                "maximum": 1
              },
              "height": {
                "type": "number",
                "exclusiveMinimum": 0,
                "maximum": 1
              }
            },
            "required": [
              "x",
              "y",
              "width",
              "height"
            ],
            "additionalProperties": false
          }
        },
        "required": [
          "panel"
        ],
        "additionalProperties": false
      }
    },
    "colors": {
      "description": "Replace colors from the brief's palette across all panels, e.g. {\"#153f30\":\"#153168\"}.",
      "type": "object",
      "propertyNames": {
        "type": "string",
        "pattern": "^#[0-9a-fA-F]{6}$"
      },
      "additionalProperties": {
        "type": "string",
        "pattern": "^#[0-9a-fA-F]{6}$"
      }
    },
    "titleFont": {
      "description": "Optional title font family from list_fonts. Check weights and re-preview.",
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "platform": {
      "description": "Defaults to ios, or follows formatId.",
      "type": "string",
      "enum": [
        "ios",
        "android"
      ]
    },
    "device": {
      "description": "Defaults to phone, or follows formatId. Use tablet for iPad.",
      "type": "string",
      "enum": [
        "phone",
        "tablet",
        "desktop"
      ]
    },
    "formatId": {
      "description": "Independent dashboard format. Omit for the main canvas.",
      "type": "string",
      "enum": [
        "ios-6.5",
        "ios-6.3",
        "ios-6.1",
        "ios-duo-inner",
        "ios-duo-outer",
        "android-play-high",
        "android-tablet-play",
        "android-desktop-play"
      ]
    },
    "operations": {
      "description": "Unsaved transform_layout operations in target canvas coordinates.",
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "object",
        "description": "Transform operation object (see layout/transform editing reference)."
      }
    },
    "templateId": {
      "description": "Dashboard template ID from {}. Supply sources and replace sample copy before saving.",
      "type": "string",
      "minLength": 1
    },
    "sources": {
      "description": "Ordered captures for a dashboard template.",
      "minItems": 1,
      "maxItems": 10,
      "type": "array",
      "items": {
        "type": "string",
        "maxLength": 1024
      }
    },
    "layout": {
      "description": "An existing native draft for unsaved edits. Supply its device. Use formatId only to derive a new format from a main layout.",
      "type": "object",
      "properties": {
        "template": {
          "type": "string",
          "minLength": 1
        },
        "platform": {
          "type": "string",
          "enum": [
            "ios",
            "android",
            "both"
          ]
        },
        "canvasWidth": {
          "type": "integer",
          "exclusiveMinimum": 0
        },
        "canvasHeight": {
          "type": "integer",
          "exclusiveMinimum": 0
        },
        "backgroundColor": {
          "type": "string",
          "minLength": 1
        },
        "screens": {
          "minItems": 1,
          "type": "array",
          "items": {
            "type": "object"
          }
        }
      },
      "required": [
        "template",
        "platform",
        "canvasWidth",
        "canvasHeight",
        "backgroundColor",
        "screens"
      ]
    }
  },
  "additionalProperties": false
}
```

## screenshot_inspiration

Searches curated App Store screenshot inspiration by query, category, or reference app, or fetches full screens for one catalog appId. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "mode": {
      "type": "string",
      "enum": [
        "search",
        "get"
      ]
    },
    "similarTo": {
      "type": "string"
    },
    "query": {
      "type": "string"
    },
    "categories": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "prefer": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 20
    },
    "screensPerApp": {
      "type": "integer",
      "minimum": 1,
      "maximum": 10
    },
    "includeImages": {
      "type": "boolean"
    },
    "excludeAppIds": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "templateDevice": {
      "type": "string"
    },
    "appId": {
      "type": "string"
    },
    "screens": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 0
      }
    },
    "size": {
      "type": "string"
    }
  },
  "required": [
    "mode"
  ],
  "additionalProperties": false
}
```

## get_design_profile

Returns the project's saved art direction: brand and status colors, fonts, personality, device and artwork stance, inspiration references and notes. Every variant and later session should follow it. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "projectId"
  ],
  "additionalProperties": false
}
```

## save_design_profile

Saves the project's art direction so all variants and later sessions stay consistent. Replaces the whole profile; read it first and send the merged version. Provide profile:null to clear it. Does not change any design.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "profile": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "artwork": {
              "type": "object",
              "properties": {
                "style": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 200
                },
                "characters": {
                  "maxItems": 8,
                  "type": "array",
                  "items": {
                    "type": "string",
                    "maxLength": 100
                  }
                },
                "palette": {
                  "maxItems": 8,
                  "type": "array",
                  "items": {
                    "type": "string",
                    "pattern": "^#[0-9a-fA-F]{6}$"
                  }
                },
                "referenceAsset": {
                  "type": "string",
                  "maxLength": 240,
                  "pattern": "^illustrations\\/[a-zA-Z0-9_ -]+\\.(png|webp|jpe?g)$"
                },
                "consistentCharacters": {
                  "type": "boolean"
                }
              },
              "required": [
                "style"
              ],
              "additionalProperties": false
            },
            "brand": {
              "type": "object",
              "properties": {
                "primary": {
                  "description": "Main brand color, usually from the icon or primary buttons.",
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "secondary": {
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "accent": {
                  "description": "Highlight color for emphasis words, pills and connectors.",
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "background": {
                  "description": "Preferred screen background.",
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "text": {
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "dark": {
                  "description": "Deep brand shade for dark screens.",
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "statusColors": {
                  "description": "Value or status colors in the app UI (good/bad ranges, alerts). They keep their meaning and never become brand colors.",
                  "maxItems": 8,
                  "type": "array",
                  "items": {
                    "type": "string",
                    "pattern": "^#[0-9a-fA-F]{6}$"
                  }
                }
              },
              "additionalProperties": false
            },
            "typography": {
              "type": "object",
              "properties": {
                "headlineFont": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 80
                },
                "bodyFont": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 80
                }
              },
              "additionalProperties": false
            },
            "direction": {
              "type": "object",
              "properties": {
                "personality": {
                  "description": "e.g. [\"clinical\", \"premium\", \"calm\"].",
                  "maxItems": 6,
                  "type": "array",
                  "items": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 40
                  }
                },
                "devices": {
                  "maxItems": 4,
                  "type": "array",
                  "items": {
                    "type": "string",
                    "enum": [
                      "3d",
                      "handheld",
                      "flat",
                      "frameless"
                    ]
                  }
                },
                "illustrations": {
                  "description": "Artwork stance, e.g. \"none\", \"soft 3D organs, sparing\".",
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 120
                },
                "preserveBrandColors": {
                  "type": "boolean"
                }
              },
              "additionalProperties": false
            },
            "references": {
              "maxItems": 6,
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "appId": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 20,
                    "description": "appId from search_screenshot_inspiration."
                  },
                  "name": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 120
                  },
                  "takeaway": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 240,
                    "description": "What to take from it: structure, device treatment, type or color strategy."
                  }
                },
                "required": [
                  "appId",
                  "takeaway"
                ],
                "additionalProperties": false
              }
            },
            "notes": {
              "type": "string",
              "maxLength": 1000
            },
            "source": {
              "description": "user when the person stated or approved it, agent when inferred.",
              "type": "string",
              "enum": [
                "user",
                "agent"
              ]
            }
          },
          "additionalProperties": false
        },
        {
          "type": "null"
        }
      ]
    }
  },
  "required": [
    "projectId",
    "profile"
  ],
  "additionalProperties": false
}
```

## get_project_artwork

Returns the project's AI artwork pack: four complementary transparent illustrations grounded in the app, shown as images with layer paths for illustration nodes. With generate:true it starts the pack once per project (background job, about a minute) when none exists. Use artwork only when it fits the concept; clinical, data-first or photo-led sets often work better without it. If generation is unavailable, create assets with an external image model and upload them as project assets.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "generate": {
      "description": "Start generation when no pack exists. Uses one illustration generation.",
      "type": "boolean"
    },
    "direction": {
      "description": "Art direction for generation, e.g. \"soft clay 3D organs, muted teal and coral\". Defaults to the design profile.",
      "type": "string",
      "minLength": 1,
      "maxLength": 600
    },
    "generationJobId": {
      "description": "Job returned by an earlier call, to check progress.",
      "type": "string",
      "format": "uuid"
    },
    "includeImages": {
      "description": "Default true.",
      "type": "boolean"
    }
  },
  "required": [
    "projectId"
  ],
  "additionalProperties": false
}
```

## measure_design

Computes safe device bounds, headline font sizing that avoids wrapping or clipping, or calibrated magnifier callout coordinates for a screenshot layout. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "kind": {
      "type": "string",
      "enum": [
        "fit_device",
        "fit_headline",
        "suggest_magnifier"
      ]
    },
    "display": {
      "type": "object"
    },
    "target": {
      "type": "object"
    },
    "position": {
      "type": "object"
    },
    "scale": {
      "type": "number"
    },
    "text": {
      "type": "string"
    },
    "width": {
      "type": "number"
    },
    "height": {
      "type": "number"
    },
    "maxSize": {
      "type": "number"
    },
    "em": {
      "type": "boolean"
    },
    "font": {
      "type": "string"
    },
    "weight": {
      "type": [
        "string",
        "number"
      ]
    },
    "crop": {
      "type": "object"
    },
    "screenshotId": {
      "type": "string"
    },
    "targetWidth": {
      "type": "number"
    },
    "previewMeasurement": {
      "type": "object"
    },
    "projectedCapture": {
      "type": "object"
    }
  },
  "required": [
    "kind"
  ],
  "additionalProperties": false
}
```

## open_design

Open a private 24-hour revision of a saved variant in one language. Optional replacement layout, gallery composition, or video config starts a new draft without saving. Graphics requires format. Returns compact element IDs and positions.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "kind": {
      "default": "screenshots",
      "type": "string",
      "enum": [
        "screenshots",
        "graphics",
        "video"
      ]
    },
    "variantId": {
      "type": "string",
      "format": "uuid"
    },
    "language": {
      "type": "string",
      "minLength": 1,
      "maxLength": 40
    },
    "device": {
      "default": "phone",
      "type": "string",
      "enum": [
        "phone",
        "tablet",
        "desktop"
      ]
    },
    "format": {
      "type": "string",
      "minLength": 1
    },
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "source": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "template": {
              "type": "string",
              "minLength": 1
            },
            "platform": {
              "type": "string",
              "enum": [
                "ios",
                "android",
                "both"
              ]
            },
            "canvasWidth": {
              "type": "integer",
              "exclusiveMinimum": 0
            },
            "canvasHeight": {
              "type": "integer",
              "exclusiveMinimum": 0
            },
            "backgroundColor": {
              "type": "string",
              "minLength": 1
            },
            "screens": {
              "minItems": 1,
              "type": "array",
              "items": {
                "type": "object"
              }
            }
          },
          "required": [
            "template",
            "platform",
            "canvasWidth",
            "canvasHeight",
            "backgroundColor",
            "screens"
          ]
        },
        {
          "type": "object",
          "properties": {
            "composition": {
              "type": "object",
              "description": "Gallery composition object (same schema as compose_screenshot_layout)."
            }
          },
          "required": [
            "composition"
          ],
          "additionalProperties": false
        },
        {
          "type": "object"
        }
      ]
    }
  },
  "required": [
    "variantId",
    "language",
    "projectId"
  ],
  "additionalProperties": false
}
```

## inspect_design

Read compact screen or scene summaries, detailed nodes, or the full document of a specific revision. Indexes are zero-based.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "sessionId": {
      "type": "string",
      "format": "uuid"
    },
    "revision": {
      "type": "integer",
      "minimum": 1,
      "maximum": 10000
    },
    "screens": {
      "minItems": 1,
      "maxItems": 10,
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 0
      }
    },
    "nodeId": {
      "type": "string"
    },
    "detail": {
      "default": "summary",
      "type": "string",
      "enum": [
        "summary",
        "nodes",
        "document"
      ]
    }
  },
  "required": [
    "projectId",
    "sessionId",
    "revision"
  ],
  "additionalProperties": false
}
```

## edit_design

Apply a batch of up to 100 creative operations to an unsaved revision and return a JPEG for affected screens. Supports full layout/node editing (add_node, delete_node, update_node with dot-notation, update_screen, update_layout, replace_color, set_z_order, set_headline, fit_text, move_by, fit_device, extend_across_screens, replace_capture, apply_style, align, distribute, reorder_screens) and full video editing (update_scene, add_scene, delete_scene, reorder_scenes, update_theme, update_video). Supports undo/redo, fork branching, and dryRun.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "sessionId": {
      "type": "string",
      "format": "uuid"
    },
    "revision": {
      "type": "integer",
      "minimum": 1,
      "maximum": 10000
    },
    "operations": {
      "minItems": 1,
      "maxItems": 100,
      "type": "array",
      "items": {
        "oneOf": [
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "set_headline"
              },
              "screen": {
                "type": "integer",
                "minimum": 0
              },
              "nodeId": {
                "description": "Omit to edit a stacked title group. Separate the lines with a newline to keep an explicit split.",
                "type": "string",
                "minLength": 1
              },
              "text": {
                "type": "string",
                "minLength": 1,
                "maxLength": 500
              },
              "autoFit": {
                "type": "boolean"
              },
              "width": {
                "type": "number",
                "exclusiveMinimum": 0
              },
              "height": {
                "type": "number",
                "exclusiveMinimum": 0
              },
              "maxSize": {
                "type": "number",
                "exclusiveMinimum": 0
              },
              "maxLines": {
                "default": 2,
                "type": "integer",
                "minimum": 1,
                "maximum": 2
              },
              "em": {
                "default": 0.56,
                "type": "number",
                "exclusiveMinimum": 0
              }
            },
            "required": [
              "action",
              "screen",
              "text"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "fit_text"
              },
              "screen": {
                "type": "integer",
                "minimum": 0
              },
              "nodeId": {
                "type": "string",
                "minLength": 1
              },
              "width": {
                "type": "number",
                "exclusiveMinimum": 0
              },
              "height": {
                "type": "number",
                "exclusiveMinimum": 0
              },
              "maxSize": {
                "type": "number",
                "exclusiveMinimum": 0
              },
              "maxLines": {
                "default": 2,
                "type": "integer",
                "minimum": 1,
                "maximum": 2
              },
              "em": {
                "default": 0.56,
                "type": "number",
                "exclusiveMinimum": 0
              }
            },
            "required": [
              "action",
              "screen",
              "nodeId"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "move_by"
              },
              "screen": {
                "type": "integer",
                "minimum": 0
              },
              "nodeId": {
                "type": "string",
                "minLength": 1
              },
              "dx": {
                "default": 0,
                "type": "number"
              },
              "dy": {
                "default": 0,
                "type": "number"
              }
            },
            "required": [
              "action",
              "screen",
              "nodeId"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "fit_device"
              },
              "screen": {
                "type": "integer",
                "minimum": 0
              },
              "nodeId": {
                "type": "string",
                "minLength": 1
              },
              "display": {
                "type": "object",
                "properties": {
                  "x": {
                    "type": "number"
                  },
                  "y": {
                    "type": "number"
                  },
                  "width": {
                    "type": "number",
                    "exclusiveMinimum": 0
                  },
                  "height": {
                    "type": "number",
                    "exclusiveMinimum": 0
                  }
                },
                "required": [
                  "x",
                  "y",
                  "width",
                  "height"
                ],
                "additionalProperties": false
              },
              "target": {
                "type": "object",
                "properties": {
                  "x": {
                    "type": "number"
                  },
                  "y": {
                    "type": "number"
                  },
                  "width": {
                    "type": "number",
                    "exclusiveMinimum": 0
                  },
                  "height": {
                    "type": "number",
                    "exclusiveMinimum": 0
                  }
                },
                "required": [
                  "x",
                  "y",
                  "width",
                  "height"
                ],
                "additionalProperties": false
              }
            },
            "required": [
              "action",
              "screen",
              "nodeId",
              "display",
              "target"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "extend_across_screens"
              },
              "screen": {
                "type": "integer",
                "minimum": 0
              },
              "nodeId": {
                "type": "string",
                "minLength": 1
              },
              "enabled": {
                "default": true,
                "type": "boolean"
              }
            },
            "required": [
              "action",
              "screen",
              "nodeId"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "replace_capture"
              },
              "screen": {
                "type": "integer",
                "minimum": 0
              },
              "nodeId": {
                "type": "string",
                "minLength": 1
              },
              "path": {
                "type": "string",
                "minLength": 1
              },
              "platform": {
                "type": "string",
                "enum": [
                  "ios",
                  "android"
                ]
              }
            },
            "required": [
              "action",
              "screen",
              "nodeId",
              "path"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "apply_style"
              },
              "screens": {
                "minItems": 1,
                "type": "array",
                "items": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "nodeType": {
                "type": "string",
                "enum": [
                  "text",
                  "screenshot",
                  "illustration",
                  "magnifier",
                  "pill",
                  "badge",
                  "logo",
                  "emoji",
                  "blob",
                  "rating",
                  "header"
                ]
              },
              "changes": {
                "type": "object"
              }
            },
            "required": [
              "action",
              "nodeType",
              "changes"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "update_node"
              },
              "screen": {
                "type": "integer",
                "minimum": 0
              },
              "nodeId": {
                "type": "string",
                "minLength": 1
              },
              "changes": {
                "type": "object"
              }
            },
            "required": [
              "action",
              "screen",
              "nodeId",
              "changes"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "add_node"
              },
              "screen": {
                "type": "integer",
                "minimum": 0
              },
              "nodeType": {
                "type": "string",
                "enum": [
                  "screen",
                  "text",
                  "screenshot",
                  "illustration",
                  "magnifier",
                  "pill",
                  "badge",
                  "logo",
                  "emoji",
                  "blob",
                  "rating",
                  "header"
                ]
              },
              "node": {
                "type": "object"
              },
              "index": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "action",
              "nodeType",
              "node"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "delete_node"
              },
              "screen": {
                "type": "integer",
                "minimum": 0
              },
              "nodeId": {
                "type": "string",
                "minLength": 1
              }
            },
            "required": [
              "action"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "update_screen"
              },
              "screens": {
                "minItems": 1,
                "type": "array",
                "items": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "changes": {
                "type": "object"
              }
            },
            "required": [
              "action",
              "changes"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "update_layout"
              },
              "changes": {
                "type": "object"
              }
            },
            "required": [
              "action",
              "changes"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "replace_color"
              },
              "find": {
                "type": "string",
                "pattern": "^#[0-9a-fA-F]{3,8}$"
              },
              "replace": {
                "type": "string",
                "pattern": "^#[0-9a-fA-F]{3,8}$"
              },
              "screens": {
                "minItems": 1,
                "type": "array",
                "items": {
                  "type": "integer",
                  "minimum": 0
                }
              }
            },
            "required": [
              "action",
              "find",
              "replace"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "set_z_order"
              },
              "screen": {
                "type": "integer",
                "minimum": 0
              },
              "nodeId": {
                "type": "string",
                "minLength": 1
              },
              "placement": {
                "type": "string",
                "enum": [
                  "front",
                  "back",
                  "forward",
                  "backward"
                ]
              }
            },
            "required": [
              "action",
              "screen",
              "nodeId",
              "placement"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "reorder_screens"
              },
              "order": {
                "minItems": 1,
                "type": "array",
                "items": {
                  "type": "integer",
                  "minimum": 0
                }
              }
            },
            "required": [
              "action",
              "order"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "align"
              },
              "screen": {
                "type": "integer",
                "minimum": 0
              },
              "nodeIds": {
                "minItems": 2,
                "type": "array",
                "items": {
                  "type": "string",
                  "minLength": 1
                }
              },
              "axis": {
                "type": "string",
                "enum": [
                  "x",
                  "y"
                ]
              },
              "value": {
                "type": "number"
              }
            },
            "required": [
              "action",
              "screen",
              "nodeIds",
              "axis"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "distribute"
              },
              "screen": {
                "type": "integer",
                "minimum": 0
              },
              "nodeIds": {
                "minItems": 3,
                "type": "array",
                "items": {
                  "type": "string",
                  "minLength": 1
                }
              },
              "axis": {
                "type": "string",
                "enum": [
                  "x",
                  "y"
                ]
              }
            },
            "required": [
              "action",
              "screen",
              "nodeIds",
              "axis"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "update_scene"
              },
              "scene": {
                "type": "integer",
                "minimum": 0
              },
              "changes": {
                "type": "object"
              }
            },
            "required": [
              "action",
              "scene",
              "changes"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "add_scene"
              },
              "scene": {
                "type": "object"
              },
              "index": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "action",
              "scene"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "delete_scene"
              },
              "scene": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "action",
              "scene"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "reorder_scenes"
              },
              "order": {
                "minItems": 1,
                "type": "array",
                "items": {
                  "type": "integer",
                  "minimum": 0
                }
              }
            },
            "required": [
              "action",
              "order"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "update_theme"
              },
              "changes": {
                "type": "object"
              }
            },
            "required": [
              "action",
              "changes"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "action": {
                "type": "string",
                "const": "update_video"
              },
              "changes": {
                "type": "object"
              }
            },
            "required": [
              "action",
              "changes"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "history": {
      "type": "string",
      "enum": [
        "undo",
        "redo"
      ]
    },
    "fork": {
      "type": "boolean"
    },
    "preview": {
      "default": "affected",
      "type": "string",
      "enum": [
        "affected",
        "all",
        "none"
      ]
    },
    "dryRun": {
      "type": "boolean"
    }
  },
  "required": [
    "projectId",
    "sessionId",
    "revision"
  ],
  "additionalProperties": false
}
```

## save_design

Commit an explicitly chosen revision to its original variant, language and device or format. Rechecks the saved version and rejects stale changes. Replaces the scoped design.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "sessionId": {
      "type": "string",
      "format": "uuid"
    },
    "revision": {
      "type": "integer",
      "minimum": 1,
      "maximum": 10000
    },
    "target": {
      "type": "object",
      "properties": {
        "kind": {
          "default": "screenshots",
          "type": "string",
          "enum": [
            "screenshots",
            "graphics",
            "video"
          ]
        },
        "variantId": {
          "type": "string",
          "format": "uuid"
        },
        "language": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40
        },
        "device": {
          "default": "phone",
          "type": "string",
          "enum": [
            "phone",
            "tablet",
            "desktop"
          ]
        },
        "format": {
          "type": "string",
          "minLength": 1
        }
      },
      "required": [
        "variantId",
        "language"
      ],
      "additionalProperties": false
    }
  },
  "required": [
    "projectId",
    "sessionId",
    "revision",
    "target"
  ],
  "additionalProperties": false
}
```

## review_design

Review an unsaved screenshot or graphics revision for composition, headlines and contrast. Reports structural findings without rendering.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "sessionId": {
      "type": "string",
      "format": "uuid"
    },
    "revision": {
      "type": "integer",
      "minimum": 1,
      "maximum": 10000
    }
  },
  "required": [
    "projectId",
    "sessionId",
    "revision"
  ],
  "additionalProperties": false
}
```

## preview_design

Render one revision or compare up to three unsaved revisions as separate JPEGs. No save or export.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "sessionId": {
      "type": "string",
      "format": "uuid"
    },
    "revision": {
      "type": "integer",
      "minimum": 1,
      "maximum": 10000
    },
    "screens": {
      "minItems": 1,
      "maxItems": 10,
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 0
      }
    },
    "compare": {
      "minItems": 1,
      "maxItems": 2,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "sessionId": {
            "type": "string",
            "format": "uuid"
          },
          "revision": {
            "type": "integer",
            "exclusiveMinimum": 0
          }
        },
        "required": [
          "sessionId",
          "revision"
        ],
        "additionalProperties": false
      }
    }
  },
  "required": [
    "projectId",
    "sessionId",
    "revision"
  ],
  "additionalProperties": false
}
```
