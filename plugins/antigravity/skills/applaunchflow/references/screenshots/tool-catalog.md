# screenshots tool catalog

Generated from the registered hosted MCP schema. Do not edit by hand; run `npm run sync:claude-catalogs`.

This is a reference, not a script to execute in order. Read only the tool needed for the task. The host's actual tool/input schema takes precedence if versions differ. Never call a tool hidden by the host, and never copy synthetic IDs into a real request.

## browse_editor_catalog

Discover what visual options, configurations, devices, presets, and design elements are possible in AppLaunchFlow Screenshot Studio and Social Graphics: 5 3D device models & pose recipes, 82 calibrated handheld poses (164 mirrored), Widescreen TV, 182 vector design elements, 31 curated illustration elements, 6 social proof presentations, standalone UI spotlights, artwork effects, and background/layout settings. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "section": {
      "default": "overview",
      "description": "Which catalog section to inspect.",
      "type": "string",
      "enum": [
        "overview",
        "3d_devices",
        "handheld_devices",
        "design_elements",
        "curated_elements",
        "social_proof",
        "spotlights_and_effects",
        "settings_and_backgrounds"
      ]
    },
    "family": {
      "description": "For handheld_devices: filter by phone family.",
      "type": "string",
      "enum": [
        "iphone",
        "android",
        "duo"
      ]
    },
    "appearance": {
      "description": "For handheld_devices: filter by hand lighting style.",
      "type": "string",
      "enum": [
        "normal",
        "dim-light",
        "silhouette"
      ]
    },
    "orientation": {
      "description": "For handheld_devices: filter by grip orientation.",
      "type": "string",
      "enum": [
        "upright",
        "lean-left",
        "lean-right",
        "top-hanging"
      ]
    },
    "category": {
      "description": "For design_elements (arrows, shapes, highlights, organic, waves, accents, patterns) or curated_elements (people, communication, media, education, time-place, data-finance, wellness).",
      "type": "string"
    },
    "search": {
      "description": "Keyword filter over element IDs, labels, tags, or descriptions.",
      "type": "string",
      "maxLength": 100
    },
    "offset": {
      "description": "For handheld_devices, design_elements and curated_elements, provide the previous nextOffset with the same filters. A null nextOffset ends the list.",
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 200
    }
  },
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## preview_editor_catalog

Returns a labeled visual contact sheet image (or one exact handheld pose image, including -mirrored) as MCP image content so you can visually inspect 3D angles, handheld grips, vector design elements, curated illustrations, and social proof presentations before choosing an ID. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "sheet": {
      "description": "Labeled contact sheet to inspect visually (from browse_editor_catalog visualSheets).",
      "type": "string",
      "enum": [
        "handheld-iphone-normal",
        "handheld-iphone-dim-light",
        "handheld-iphone-silhouette",
        "handheld-android-normal",
        "handheld-duo-all",
        "devices-3d-poses",
        "elements-arrows",
        "elements-shapes",
        "elements-highlights",
        "elements-organic",
        "elements-waves",
        "elements-accents",
        "elements-curated",
        "social-proof-presentations"
      ]
    },
    "handheldVariant": {
      "description": "Inspect one exact calibrated handheld frame thumbnail, e.g. \"handheld-ymsc3k\" or \"handheld-ymsc3k-mirrored\".",
      "type": "string",
      "minLength": 1,
      "maxLength": 100
    }
  },
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## prepare_screenshot_styles

Generates or reuses personalized screenshot-layout candidates for every phone, tablet and desktop template. Returns a catalogKey, templateIds and galleryUrl for cached V1/V2 picker display. Matching app context and source paths reuse cached candidates. Preparation does not create a variant or open a picker.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Project id: the same UUID as projectId from list_projects/get_project (generationId is its legacy name). You may provide projectId instead. Project/generation UUID.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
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
      "description": "Alias of generationId (the project id).",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "selectedScreenshotPaths"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema"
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
    "generationId": {
      "description": "Project id: the same UUID as projectId from list_projects/get_project (generationId is its legacy name). You may provide projectId instead. Project UUID from prepare_screenshot_styles. Provide together with catalogKey to show the real personalized previews.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "catalogKey": {
      "description": "Catalog key from prepare_screenshot_styles. Provide together with generationId.",
      "type": "string",
      "minLength": 1,
      "maxLength": 128
    },
    "projectId": {
      "description": "Alias of generationId (the project id).",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## apply_screenshot_style

Creates a new screenshot variant from a prepared personalized catalog and the specified template/palette selection. Reuses cached candidate layouts without another generation and returns the editor link. Existing variants are preserved.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Project id: the same UUID as projectId from list_projects/get_project (generationId is its legacy name). You may provide projectId instead.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
      "description": "Alias of generationId (the project id).",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "catalogKey",
    "templateId"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## get_layout

Returns saved screenshot layouts for one variant and language, including independent phone-format layouts, an editor link, a client-rendered preview widget when a language is specified, and a same-target editing read receipt. Main/mobile changes do not implicitly update independent phone formats. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Project id: the same UUID as projectId from list_projects/get_project (generationId is its legacy name). You may provide projectId instead.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "language": {
      "description": "Required for editing: use the exact language from the project's translations. If omitted, this only lists translations; call get_layout again with a returned language before transform_layout.",
      "type": "string",
      "minLength": 1
    },
    "variantId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "sign": {
      "type": "boolean"
    },
    "previewLayout": {
      "description": "Focus the widget on a saved layout or format. Defaults to mobile when previewScreens is specified. Does not change the returned document.",
      "type": "string",
      "enum": [
        "mobile",
        "tablet",
        "desktop",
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
    "previewScreens": {
      "description": "Preview one to six zero-based screen positions in design order. Use for later screens in long sets. Requires language.",
      "minItems": 1,
      "maxItems": 6,
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 0,
        "maximum": 9007199254740991
      }
    },
    "projectId": {
      "description": "Alias of generationId (the project id).",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## save_layout

Replaces complete saved screenshot layouts for the specified device sizes and language. Omitted formatLayouts preserves independent formats; an empty map resets them. Main layouts do not overwrite independent phone-format layouts. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Watch and TV have dedicated frames. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Project id: the same UUID as projectId from list_projects/get_project (generationId is its legacy name). You may provide projectId instead.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "language": {
      "type": "string"
    },
    "variantId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "formatLayouts": {
      "description": "Complete override map of Layouts or {composition: inputs} for the keyed formats. Keys include ios-duo-inner and ios-duo-outer. Omit to preserve; {} resets all formats to follow main.",
      "type": "object",
      "propertyNames": {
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
      "additionalProperties": {
        "type": "object",
        "propertyNames": {
          "type": "string"
        },
        "additionalProperties": {}
      }
    },
    "mobileLayout": {
      "type": "object",
      "propertyNames": {
        "type": "string"
      },
      "additionalProperties": {},
      "description": "Complete phone Layout or {composition: inputs} for a gallery draft. All compact saves require explicit variantId and matching target."
    },
    "tabletLayout": {
      "type": "object",
      "propertyNames": {
        "type": "string"
      },
      "additionalProperties": {},
      "description": "Complete Layout object for the tablet canvas. Or {composition: inputs} with tablet captures."
    },
    "desktopLayout": {
      "description": "Omit to preserve desktop. Supply the complete desktop layout or {composition: inputs} with desktop captures to replace it, or null to clear it.",
      "anyOf": [
        {
          "type": "object",
          "propertyNames": {
            "type": "string"
          },
          "additionalProperties": {}
        },
        {
          "type": "null"
        }
      ]
    },
    "projectId": {
      "description": "Alias of generationId (the project id).",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "language",
    "mobileLayout",
    "tabletLayout"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## transform_layout

Applies scoped operations to saved screenshot layouts. Put screens and selector inside each operation target. Hosted edits require a fresh same-target read receipt. Every target requires nodeType; missing nodeId matches all nodes of that type within the selected screens. Dot-notation preserves sibling fields; null removes a field. Defaults to mobile only. Independent formatId edits and resetFormat are supported. Layout, font, device and asset validation occurs before saving.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Project id: the same UUID as projectId from list_projects/get_project (generationId is its legacy name). You may provide projectId instead.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "language": {
      "type": "string"
    },
    "variantId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "formatId": {
      "description": "Edit this phone format instead of mobile/tablet/desktop. Never combine with layouts. Existing independent formats do not follow later mobile edits.",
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
    "resetAlso": {
      "description": "Additional languages for an explicitly approved format reset. Read each first. Requires variantId and atomic false. Replaces custom images and fonts with Main. Results are per language.",
      "minItems": 1,
      "maxItems": 99,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "language": {
            "type": "string",
            "minLength": 1,
            "maxLength": 32
          },
          "readReceipt": {
            "type": "string"
          }
        },
        "required": [
          "language"
        ],
        "additionalProperties": false
      }
    },
    "resetFormat": {
      "description": "With formatId and no operations, remove that format override so it follows the main layout again. Requires a fresh get_layout read receipt.",
      "type": "boolean"
    },
    "atomic": {
      "type": "boolean"
    },
    "layouts": {
      "description": "Which layout sizes to transform. Defaults to ['mobile']; include 'tablet' / 'desktop' only when the user asks for them.",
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
    "operations": {
      "default": [],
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
            "description": "Operation type. update_node merges changes into every matched node (null removes a field). replace_color is a find-and-replace for colors across the layout — use it for bulk color changes instead of updating each text node individually. Example: {type:'replace_color', target:{nodeType:'screen'}, changes:{find:'#F6EFE9', replace:'#7C3AED'}} replaces that color everywhere (text marks, icon colors, backgrounds). Use screens:'all' to replace across all screens, or screens:[6] for a single screen. For screens reorder takes changes.order as the screen IDs in reading order. For layers reorder takes changes.order (node ids back-to-front) and permutes the zIndex values those nodes already have. bring_to_front / send_to_back move the matched node(s) above / below every other element on their screen (all node types share one zIndex order per screen)."
          },
          "target": {
            "type": "object",
            "properties": {
              "nodeType": {
                "type": "string",
                "description": "REQUIRED. The node type to target: 'layout' (layout-level fields: backgroundColor, backgroundGradient, colorRefs, orientation, screenshotGap, phoneFormatImagesOnly, layerGroups, themeColors {role: hex} recoloring linked elements like the editor's Theme panel, themePaletteMode 'v1'|'v2'), 'screen', 'text', 'screenshot', 'illustration', 'magnifier', 'pill', 'badge', 'blob', 'rating', 'logo', 'emoji', 'header', 'panoramaBackground', 'backgroundImage'."
              },
              "nodeId": {
                "description": "Optional. Target a specific node by id. If omitted, the operation applies to ALL nodes of nodeType in the target screens.",
                "type": "string",
                "minLength": 1
              },
              "selector": {
                "description": "Optional. Target screens by id: 'screenId:<id>'. Do NOT use '#' prefix.",
                "type": "string",
                "pattern": "^(?:screen[_:]\\d+|screenId:\\S.*|all[_:](?:texts|headers))$"
              },
              "screens": {
                "description": "Optional. Target specific screens by index array (e.g. [0, 1, 2]) or 'all' for every screen. If omitted, targets all screens.",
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
                      "minimum": 0,
                      "maximum": 9007199254740991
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
            "propertyNames": {
              "type": "string"
            },
            "additionalProperties": {},
            "description": "Fields to set. Dot paths can edit a nested array entry such as richContent.content.0.content.0.text. A null value REMOVES that field: {backgroundGradient:null}, {shadow:null}, {iosPath:null}. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Watch and TV have dedicated frames. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D. Asset fields: screenshot.path, illustration.path / logo.path, screen backgroundImage.storagePath, panoramaBackground.storagePath — relative project paths from upload_asset / list_assets."
          },
          "platform": {
            "description": "Screenshot path changes only. Omit to replace the image on BOTH platforms (clears iosPath/androidPath overrides, like the editor's Replace). Set to store changes.path as that platform's override only.",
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
    "readReceipt": {
      "description": "Hosted connector only: provide the readReceipt returned by the immediately preceding get_layout call.",
      "type": "string"
    },
    "projectId": {
      "description": "Alias of generationId (the project id).",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "language"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```

## translate_layouts

Translates screenshot-layout text into requested languages while preserving composition and language-specific images. Requires an existing source layout. Re-running a target language re-syncs its design from the source and can replace manual target-language design tweaks. Subject to translation allowances.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Project id: the same UUID as projectId from list_projects/get_project (generationId is its legacy name). You may provide projectId instead. The project/generation UUID.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "variantId": {
      "description": "Variant to translate. If omitted, uses the active variant.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "targetLanguages": {
      "minItems": 1,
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
      },
      "description": "Array of target language codes (e.g. ['en', 'ja', 'de']). Use el for Greek (el-GR), he for Hebrew (iw-IL), fil for Filipino, or for Odia, pa for Punjabi. The source language is auto-detected and excluded."
    },
    "layouts": {
      "description": "Which layout sizes to translate. Defaults to ['mobile', 'tablet']. Include 'desktop' only if the project has a desktop layout.",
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
    "projectId": {
      "description": "Alias of generationId (the project id).",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "targetLanguages"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## list_translations

Lists available screenshot-layout translations and source-language metadata for a project or variant. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Project id: the same UUID as projectId from list_projects/get_project (generationId is its legacy name). You may provide projectId instead.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "variantId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "projectId": {
      "description": "Alias of generationId (the project id).",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## apply_locale_screenshots

Assigns language-specific screenshot assets to existing translated device frames. Sources are locale folders, per-language paths or a shared path list. Assignment follows document order; unfilled frames retain their images and excess sources are reported. Preview mode returns assignments without saving. Apply mode replaces only the targeted translation images.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "variantId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$",
      "description": "Screenshot variant to update."
    },
    "languages": {
      "description": "Translations to update; defaults to every language the source covers.",
      "maxItems": 51,
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "deviceType": {
      "default": "mobile",
      "type": "string",
      "enum": [
        "mobile",
        "tablet",
        "desktop"
      ]
    },
    "platform": {
      "default": "both",
      "type": "string",
      "enum": [
        "ios",
        "android",
        "both"
      ]
    },
    "localeFolders": {
      "type": "object",
      "propertyNames": {
        "type": "string"
      },
      "additionalProperties": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "screenshotPathsByLanguage": {
      "type": "object",
      "propertyNames": {
        "type": "string"
      },
      "additionalProperties": {
        "maxItems": 500,
        "type": "array",
        "items": {
          "type": "string"
        }
      }
    },
    "screenshotPaths": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "preview": {
      "description": "Return the frame assignments without saving.",
      "type": "boolean"
    }
  },
  "required": [
    "projectId",
    "variantId"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## sync_layout

Copies a screenshot variant's source-language design to its other languages while retaining translated text and language-specific screenshots. Existing language-specific design tweaks are replaced. Optional missing-image fill and changed-text translation are supported.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "generationId": {
      "description": "Project id: the same UUID as projectId from list_projects/get_project (generationId is its legacy name). You may provide projectId instead.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "variantId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "fillMissingImages": {
      "type": "boolean"
    },
    "translateChangedText": {
      "type": "boolean"
    },
    "projectId": {
      "description": "Alias of generationId (the project id).",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## preview_layout

Prepares a saved screenshot variant or an unsaved draft for low-resolution rendering in the client widget. Requires project access. With review:true, returns a reference for visual inspection of the client image. Use browserPreview:true instead for a private single-use browser link without a widget. No server rendering, saves or exports.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "browserPreview": {
      "description": "For agents with a browser but no widget support. Returns a private one-use dashboard URL valid for five minutes. Do not combine with review:true.",
      "type": "boolean"
    },
    "review": {
      "description": "Set true for visual inspection in a widget host with app tool calls. The client shares one temporary PNG for this request. Provide the returned review object to view_review_snapshot.",
      "type": "boolean"
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "variantId": {
      "description": "Saved screenshot variant. Omit for the active variant or when supplying a draft.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
      "description": "Distinct zero-based positions in design order. Defaults to the first six.",
      "minItems": 1,
      "maxItems": 6,
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 0,
        "maximum": 9007199254740991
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
              "exclusiveMinimum": 0,
              "maximum": 9007199254740991
            },
            "canvasHeight": {
              "type": "integer",
              "exclusiveMinimum": 0,
              "maximum": 9007199254740991
            },
            "backgroundColor": {
              "type": "string",
              "minLength": 1
            },
            "screens": {
              "minItems": 1,
              "type": "array",
              "items": {
                "type": "object",
                "propertyNames": {
                  "type": "string"
                },
                "additionalProperties": {}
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
          ],
          "additionalProperties": {}
        },
        {
          "type": "object",
          "properties": {
            "composition": {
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
                        "description": "Operation type. update_node merges changes into every matched node (null removes a field). replace_color is a find-and-replace for colors across the layout — use it for bulk color changes instead of updating each text node individually. Example: {type:'replace_color', target:{nodeType:'screen'}, changes:{find:'#F6EFE9', replace:'#7C3AED'}} replaces that color everywhere (text marks, icon colors, backgrounds). Use screens:'all' to replace across all screens, or screens:[6] for a single screen. For screens reorder takes changes.order as the screen IDs in reading order. For layers reorder takes changes.order (node ids back-to-front) and permutes the zIndex values those nodes already have. bring_to_front / send_to_back move the matched node(s) above / below every other element on their screen (all node types share one zIndex order per screen)."
                      },
                      "target": {
                        "type": "object",
                        "properties": {
                          "nodeType": {
                            "type": "string",
                            "description": "REQUIRED. The node type to target: 'layout' (layout-level fields: backgroundColor, backgroundGradient, colorRefs, orientation, screenshotGap, phoneFormatImagesOnly, layerGroups, themeColors {role: hex} recoloring linked elements like the editor's Theme panel, themePaletteMode 'v1'|'v2'), 'screen', 'text', 'screenshot', 'illustration', 'magnifier', 'pill', 'badge', 'blob', 'rating', 'logo', 'emoji', 'header', 'panoramaBackground', 'backgroundImage'."
                          },
                          "nodeId": {
                            "description": "Optional. Target a specific node by id. If omitted, the operation applies to ALL nodes of nodeType in the target screens.",
                            "type": "string",
                            "minLength": 1
                          },
                          "selector": {
                            "description": "Optional. Target screens by id: 'screenId:<id>'. Do NOT use '#' prefix.",
                            "type": "string",
                            "pattern": "^(?:screen[_:]\\d+|screenId:\\S.*|all[_:](?:texts|headers))$"
                          },
                          "screens": {
                            "description": "Optional. Target specific screens by index array (e.g. [0, 1, 2]) or 'all' for every screen. If omitted, targets all screens.",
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
                                  "minimum": 0,
                                  "maximum": 9007199254740991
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
                        "propertyNames": {
                          "type": "string"
                        },
                        "additionalProperties": {},
                        "description": "Fields to set. Dot paths can edit a nested array entry such as richContent.content.0.content.0.text. A null value REMOVES that field: {backgroundGradient:null}, {shadow:null}, {iosPath:null}. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Watch and TV have dedicated frames. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D. Asset fields: screenshot.path, illustration.path / logo.path, screen backgroundImage.storagePath, panoramaBackground.storagePath — relative project paths from upload_asset / list_assets."
                      },
                      "platform": {
                        "description": "Screenshot path changes only. Omit to replace the image on BOTH platforms (clears iosPath/androidPath overrides, like the editor's Replace). Set to store changes.path as that platform's override only.",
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
                }
              },
              "required": [
                "direction",
                "panels"
              ],
              "additionalProperties": false
            }
          },
          "required": [
            "composition"
          ],
          "additionalProperties": false
        }
      ]
    }
  },
  "required": [
    "projectId"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "snapshotId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```

## list_export_formats

Lists screenshot export formats, device families, platforms, authored dimensions and available resolution presets. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {},
  "$schema": "https://json-schema.org/draft/2020-12/schema"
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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "variantId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "formats": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "resolutions": {
      "type": "object",
      "propertyNames": {
        "type": "string"
      },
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
        "type": "string"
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
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## get_release_render

Returns the status, progress and available download artifacts of an existing screenshot render job. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "renderId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "renderId"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## compose_screenshot_layout

Create an unsaved dashboard Layout for iOS or Android phone, tablet (iPad), desktop or a specific formatId. Use templateId + sources for a dashboard template, layout for a native draft, or direction + panels for a gallery composition. Optional operations edit the draft before saving. {} lists dashboard templates and gallery directions, direction alone returns the phone reference brief. Use dashboard 3d_devices and model3D for framed phones, tablets and desktops. Use spotlights_and_effects for measured UI details. Classic frames in copied drafts are upgraded. Supports project captures and panoramaBackground operations. No rendering, upload, save or export.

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
            "description": "Operation type. update_node merges changes into every matched node (null removes a field). replace_color is a find-and-replace for colors across the layout — use it for bulk color changes instead of updating each text node individually. Example: {type:'replace_color', target:{nodeType:'screen'}, changes:{find:'#F6EFE9', replace:'#7C3AED'}} replaces that color everywhere (text marks, icon colors, backgrounds). Use screens:'all' to replace across all screens, or screens:[6] for a single screen. For screens reorder takes changes.order as the screen IDs in reading order. For layers reorder takes changes.order (node ids back-to-front) and permutes the zIndex values those nodes already have. bring_to_front / send_to_back move the matched node(s) above / below every other element on their screen (all node types share one zIndex order per screen)."
          },
          "target": {
            "type": "object",
            "properties": {
              "nodeType": {
                "type": "string",
                "description": "REQUIRED. The node type to target: 'layout' (layout-level fields: backgroundColor, backgroundGradient, colorRefs, orientation, screenshotGap, phoneFormatImagesOnly, layerGroups, themeColors {role: hex} recoloring linked elements like the editor's Theme panel, themePaletteMode 'v1'|'v2'), 'screen', 'text', 'screenshot', 'illustration', 'magnifier', 'pill', 'badge', 'blob', 'rating', 'logo', 'emoji', 'header', 'panoramaBackground', 'backgroundImage'."
              },
              "nodeId": {
                "description": "Optional. Target a specific node by id. If omitted, the operation applies to ALL nodes of nodeType in the target screens.",
                "type": "string",
                "minLength": 1
              },
              "selector": {
                "description": "Optional. Target screens by id: 'screenId:<id>'. Do NOT use '#' prefix.",
                "type": "string",
                "pattern": "^(?:screen[_:]\\d+|screenId:\\S.*|all[_:](?:texts|headers))$"
              },
              "screens": {
                "description": "Optional. Target specific screens by index array (e.g. [0, 1, 2]) or 'all' for every screen. If omitted, targets all screens.",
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
                      "minimum": 0,
                      "maximum": 9007199254740991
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
            "propertyNames": {
              "type": "string"
            },
            "additionalProperties": {},
            "description": "Fields to set. Dot paths can edit a nested array entry such as richContent.content.0.content.0.text. A null value REMOVES that field: {backgroundGradient:null}, {shadow:null}, {iosPath:null}. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Watch and TV have dedicated frames. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D. Asset fields: screenshot.path, illustration.path / logo.path, screen backgroundImage.storagePath, panoramaBackground.storagePath — relative project paths from upload_asset / list_assets."
          },
          "platform": {
            "description": "Screenshot path changes only. Omit to replace the image on BOTH platforms (clears iosPath/androidPath overrides, like the editor's Replace). Set to store changes.path as that platform's override only.",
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
          "exclusiveMinimum": 0,
          "maximum": 9007199254740991
        },
        "canvasHeight": {
          "type": "integer",
          "exclusiveMinimum": 0,
          "maximum": 9007199254740991
        },
        "backgroundColor": {
          "type": "string",
          "minLength": 1
        },
        "screens": {
          "minItems": 1,
          "type": "array",
          "items": {
            "type": "object",
            "propertyNames": {
              "type": "string"
            },
            "additionalProperties": {}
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
      ],
      "additionalProperties": {}
    }
  },
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```

## list_release_renders

Recover a project's screenshot API exports, newest first. Returns job and variant IDs, statuses and nextCursor. Does not start or charge for an export. Excludes dashboard, graphics and video history.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
    "projectId"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema"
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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```
