# screenshots tool catalog

Generated from the registered hosted MCP schema. Do not edit by hand; run `npm run sync:claude-catalogs`.

This is a reference, not a script to execute in order. Read only the tool needed for the task. The host's actual tool/input schema takes precedence if versions differ. Never call a tool hidden by the host, and never copy synthetic IDs into a real request.

## browse_editor_catalog

Discover what visual options, configurations, devices, presets, and design elements are possible in AppLaunchFlow Screenshot Studio and Social Graphics: 7 3D device models & pose recipes, 91 calibrated handheld poses (182 mirrored), Widescreen TV, 182 vector design elements, 31 curated illustration elements, 6 social proof presentations, standalone UI spotlights, artwork effects, and background/layout settings. Read-only.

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

Returns saved screenshot layouts for one variant and language, including independent phone-format layouts, an editor link, a document-only read by default, and a same-target editing read receipt. Main/mobile changes do not implicitly update independent phone formats. Read-only.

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
    "widget": {
      "description": "Compatibility flag. Reads return data only. Use preview_screenshot_set for a server image.",
      "type": "boolean"
    },
    "previewLayout": {
      "description": "Focus the preview target on a saved layout or format. Defaults to mobile when previewScreens is specified. Does not change the returned document.",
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

Replaces complete saved screenshot layouts for the specified device sizes and language. Omitted formatLayouts preserves independent formats; an empty map resets them. Main layouts do not overwrite independent phone-format layouts. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Use apple-watch or apple-watch-ultra for 3D watches. TV has a dedicated frame. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D.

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
      "description": "Complete phone Layout, {draft: {draftId, revision}} with explicit variantId, or {composition: inputs} for a gallery draft. All compact saves require explicit variantId and matching target."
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
            "description": "Fields to set. Dot paths can edit a nested array entry such as richContent.content.0.content.0.text. A null value REMOVES that field: {backgroundGradient:null}, {shadow:null}, {iosPath:null}. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Use apple-watch or apple-watch-ultra for 3D watches. TV has a dedicated frame. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D. Asset fields: screenshot.path, illustration.path / logo.path, screen backgroundImage.storagePath, panoramaBackground.storagePath — relative project paths from upload_asset / list_assets."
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
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "revision": {
          "type": "integer",
          "exclusiveMinimum": 0,
          "maximum": 9007199254740991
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
      "description": "Distinct zero-based indices. Defaults to the first ten. Include neighbors to check shared edges.",
      "minItems": 1,
      "maxItems": 10,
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
                        "description": "Fields to set. Dot paths can edit a nested array entry such as richContent.content.0.content.0.text. A null value REMOVES that field: {backgroundGradient:null}, {shadow:null}, {iosPath:null}. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Use apple-watch or apple-watch-ultra for 3D watches. TV has a dedicated frame. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D. Asset fields: screenshot.path, illustration.path / logo.path, screen backgroundImage.storagePath, panoramaBackground.storagePath — relative project paths from upload_asset / list_assets."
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
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```

## preview_layout

Server-rendered JPEG of a saved layout or private draft. Optional browserPreview creates a private single-use link. No save or export.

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
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "revision": {
          "type": "integer",
          "exclusiveMinimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "draftId",
        "revision"
      ],
      "additionalProperties": false
    },
    "browserPreview": {
      "description": "For agents with a browser but no widget support. Returns a private one-use dashboard URL valid for five minutes. Do not combine with review:true.",
      "type": "boolean"
    },
    "review": {
      "description": "The server JPEG is returned directly for inspection, including when true.",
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
                        "description": "Fields to set. Dot paths can edit a nested array entry such as richContent.content.0.content.0.text. A null value REMOVES that field: {backgroundGradient:null}, {shadow:null}, {iosPath:null}. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Use apple-watch or apple-watch-ultra for 3D watches. TV has a dedicated frame. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D. Asset fields: screenshot.path, illustration.path / logo.path, screen backgroundImage.storagePath, panoramaBackground.storagePath — relative project paths from upload_asset / list_assets."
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
            "description": "Fields to set. Dot paths can edit a nested array entry such as richContent.content.0.content.0.text. A null value REMOVES that field: {backgroundGradient:null}, {shadow:null}, {iosPath:null}. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Use apple-watch or apple-watch-ultra for 3D watches. TV has a dedicated frame. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D. Asset fields: screenshot.path, illustration.path / logo.path, screen backgroundImage.storagePath, panoramaBackground.storagePath — relative project paths from upload_asset / list_assets."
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

## search_screenshot_inspiration

Searches AppLaunchFlow's curated library of 341 real App Store screenshot sets (2647 screenshots, 19 categories, editorial design notes) and returns a labeled contact sheet: one image per app with its complete sequence in original store order, read left to right then top to bottom. matchedScreen is a zero-based pointer and never changes the order. Results include images plus category, styles, design note, the closest AppLaunchFlow template and why it matched, followed by three startingTemplates with dashboard previews: AppLaunchFlow templates to begin concepts from and then reshape freely. Write the query in English: common purpose and design terms map to offline image and text embeddings. reviewedDeviceExamples identifies specific zero-based screens with handheld, 3d perspective or tilted devices. Other style tags describe the whole app. Broad searches mix domain matches, visual analogies and a divergent idea. For a specific reference use similarTo. Use before designing new screenshots; open a full sequence with the inspiration detail tool. Read-only; needs no project.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "similarTo": {
      "description": "Omit screen to compare entire ordered sets by appId. Specify a zero-based screen to focus similarity on one example. Default balanced combines product fit with design. Use design for grayscale composition and style across categories, purpose for similar products regardless of layout (screen ignored for ranking).",
      "type": "object",
      "properties": {
        "appId": {
          "type": "string"
        },
        "screen": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "mode": {
          "type": "string",
          "enum": [
            "balanced",
            "design",
            "purpose"
          ]
        }
      },
      "required": [
        "appId"
      ],
      "additionalProperties": false
    },
    "query": {
      "description": "In English, whatever language the user writes in: what the app does and the look you want, e.g. \"biological age and health tracking, premium, dark\". The search matches design and app purpose, not screenshot copy.",
      "type": "string",
      "maxLength": 300
    },
    "categories": {
      "maxItems": 5,
      "type": "array",
      "items": {
        "type": "string",
        "enum": [
          "fitness",
          "finance",
          "productivity",
          "wellness",
          "dating",
          "education",
          "games",
          "shopping",
          "utilities",
          "lifestyle",
          "ai",
          "developer",
          "design",
          "travel",
          "music",
          "photo-video",
          "social",
          "weather",
          "entertainment"
        ]
      }
    },
    "prefer": {
      "description": "Visual styles to favor: illustrated, dark-mode, minimalist, gradients, typography, cinematic, 3d, panoramic, handheld.",
      "maxItems": 5,
      "type": "array",
      "items": {
        "type": "string",
        "enum": [
          "illustrated",
          "dark-mode",
          "minimalist",
          "gradients",
          "typography",
          "cinematic",
          "3d",
          "panoramic",
          "handheld"
        ]
      }
    },
    "limit": {
      "description": "Sets to return, default 3.",
      "type": "integer",
      "minimum": 1,
      "maximum": 12
    },
    "screensPerApp": {
      "description": "Optional limit to the first N screens per set. Omit for the complete story in store order.",
      "type": "integer",
      "minimum": 1,
      "maximum": 10
    },
    "includeImages": {
      "description": "Default true. Set false for metadata only.",
      "type": "boolean"
    },
    "excludeAppIds": {
      "description": "Apps already reviewed.",
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "templateDevice": {
      "description": "Device for the starting template previews, default phone.",
      "type": "string",
      "enum": [
        "phone",
        "tablet",
        "desktop"
      ]
    }
  },
  "$schema": "https://json-schema.org/draft/2020-12/schema"
}
```

## get_screenshot_inspiration

Returns one library app's screenshot sequence in store order as images, with its design note, category and style guidance and the closest AppLaunchFlow template and its lesson, plus similar apps. Use with an appId from inspiration search to study how a set builds from the opening screen. Read-only; needs no project.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "appId": {
      "type": "string",
      "minLength": 1,
      "description": "appId from search_screenshot_inspiration."
    },
    "screens": {
      "description": "Zero-based screenshot positions. Default: the whole sequence (up to 10).",
      "maxItems": 10,
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 0,
        "maximum": 19
      }
    },
    "size": {
      "description": "small (230 px wide, default) or large (460 px wide).",
      "type": "string",
      "enum": [
        "small",
        "large"
      ]
    },
    "includeImages": {
      "type": "boolean"
    }
  },
  "required": [
    "appId"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema"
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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "projectId"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "includeImages": {
      "description": "Default true.",
      "type": "boolean"
    }
  },
  "required": [
    "projectId"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```

## review_screenshot_design

Critiques a saved screenshot set or an unsaved concept against art-direction rules: repeated compositions across the opening three screens, all-flat openings, wordy, small or low-contrast headlines, duplicate captures, busy or repeated artwork, off-brand and misused status colors, missing assets, broken anchors, clipped or oversized magnifiers, extra rotation, rotated artwork edges, configuration conflicts and low-resolution captures. Returns findings with fixes, a per-screen composition summary and a visual checklist to apply to the preview. Includes a server-rendered JPEG by default. Set visual:false to perform layout checks without rendering. Visual judgment requires inspecting the returned pixels.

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
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "revision": {
          "type": "integer",
          "exclusiveMinimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "draftId",
        "revision"
      ],
      "additionalProperties": false
    },
    "visual": {
      "description": "Default true. Return a server-rendered JPEG for visual inspection. False runs only structural checks.",
      "type": "boolean"
    },
    "screens": {
      "description": "Zero-based screens for visual inspection, in ascending order. Layout checks cover the set.",
      "minItems": 1,
      "maxItems": 6,
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 0,
        "maximum": 9
      }
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "variantId": {
      "description": "Saved variant. Omit for the active variant or when passing a draft.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "language": {
      "type": "string",
      "minLength": 1,
      "maxLength": 40
    },
    "device": {
      "type": "string",
      "enum": [
        "phone",
        "tablet",
        "desktop"
      ]
    },
    "platform": {
      "type": "string",
      "enum": [
        "ios",
        "android"
      ]
    },
    "layout": {
      "description": "Unsaved concept: a complete draft or {composition} from compose_screenshot_layout. Omit to review the saved design.",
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
                        "description": "Fields to set. Dot paths can edit a nested array entry such as richContent.content.0.content.0.text. A null value REMOVES that field: {backgroundGradient:null}, {shadow:null}, {iosPath:null}. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Use apple-watch or apple-watch-ultra for 3D watches. TV has a dedicated frame. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D. Asset fields: screenshot.path, illustration.path / logo.path, screen backgroundImage.storagePath, panoramaBackground.storagePath — relative project paths from upload_asset / list_assets."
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
    },
    "checkResolution": {
      "description": "Default true. Reads the first bytes of each capture to flag low-resolution sources.",
      "type": "boolean"
    }
  },
  "required": [
    "projectId"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```

## get_editor_options

Lists the configurable properties of one screenshot element type with units, ranges, dependencies (for example shadow settings need shadowEnabled), named presets, catalog examples and a ready transform operation. Use before styling magnifiers, 3D devices, handhelds, text, artwork, pills, badges or the theme. Read-only; needs no project.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "nodeType": {
      "type": "string",
      "enum": [
        "screenshot",
        "model3D",
        "handheld",
        "text",
        "magnifier",
        "illustration",
        "pill",
        "badge",
        "blob",
        "rating",
        "logo",
        "emoji",
        "screen",
        "theme",
        "panoramaBackground",
        "shadow"
      ]
    },
    "include": {
      "description": "Sections to return. Default: all.",
      "maxItems": 5,
      "type": "array",
      "items": {
        "type": "string",
        "enum": [
          "properties",
          "dependencies",
          "presets",
          "visualExamples",
          "example"
        ]
      }
    }
  },
  "required": [
    "nodeType"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```

## screenshot_draft

Private iOS phone draft. Hosted revisions last 24 hours, local revisions up to 30 minutes. Start with layout or composition. Provide draft + operations for next revision, fork:true to branch, or draft alone to retrieve the full layout. No project writes.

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
    "draft": {
      "type": "object",
      "properties": {
        "draftId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "revision": {
          "type": "integer",
          "exclusiveMinimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "draftId",
        "revision"
      ],
      "additionalProperties": false
    },
    "layout": {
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
                        "description": "Fields to set. Dot paths can edit a nested array entry such as richContent.content.0.content.0.text. A null value REMOVES that field: {backgroundGradient:null}, {shadow:null}, {iosPath:null}. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Use apple-watch or apple-watch-ultra for 3D watches. TV has a dedicated frame. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D. Asset fields: screenshot.path, illustration.path / logo.path, screen backgroundImage.storagePath, panoramaBackground.storagePath — relative project paths from upload_asset / list_assets."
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
    },
    "operations": {
      "minItems": 1,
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
            "description": "Fields to set. Dot paths can edit a nested array entry such as richContent.content.0.content.0.text. A null value REMOVES that field: {backgroundGradient:null}, {shadow:null}, {iosPath:null}. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Use apple-watch or apple-watch-ultra for 3D watches. TV has a dedicated frame. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D. Asset fields: screenshot.path, illustration.path / logo.path, screen backgroundImage.storagePath, panoramaBackground.storagePath — relative project paths from upload_asset / list_assets."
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
    "fork": {
      "type": "boolean"
    },
    "includeLayout": {
      "type": "boolean"
    }
  },
  "required": [
    "projectId"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```

## compare_screenshot_designs

Return a visual contact sheet with rows labeled A, B, C in input order for multiple options. Use 1–3 draft revisions with server rendering, or 1–3 one-use review snapshot IDs from widget previews. No save or export. For detail select a single screen.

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
    "drafts": {
      "minItems": 1,
      "maxItems": 3,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "draftId": {
            "type": "string",
            "format": "uuid",
            "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
          },
          "revision": {
            "type": "integer",
            "exclusiveMinimum": 0,
            "maximum": 9007199254740991
          }
        },
        "required": [
          "draftId",
          "revision"
        ],
        "additionalProperties": false
      }
    },
    "snapshotIds": {
      "minItems": 1,
      "maxItems": 3,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "screens": {
      "minItems": 1,
      "maxItems": 6,
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 0,
        "maximum": 9
      }
    },
    "mode": {
      "default": "compare",
      "type": "string",
      "enum": [
        "store",
        "detail",
        "compare"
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

## fit_device

Fit measured visible display bounds into a safe target rectangle, ignoring the arm. Supply the current device position, scale and both boxes in canvas units. Apply returned changes and inspect the render.

Input schema:

```json
{
  "type": "object",
  "properties": {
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
    },
    "position": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        }
      },
      "required": [
        "x",
        "y"
      ],
      "additionalProperties": false
    },
    "scale": {
      "type": "number",
      "exclusiveMinimum": 0
    }
  },
  "required": [
    "display",
    "target",
    "position",
    "scale"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```

## fit_headline

Estimate balanced headline lines and size within canvas bounds. Use measured average glyph width in em for the font if available. Inspect line breaks after rendering.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "text": {
      "type": "string",
      "minLength": 1,
      "maxLength": 180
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
    "em": {
      "default": 0.56,
      "type": "number",
      "exclusiveMinimum": 0
    },
    "font": {
      "type": "string",
      "minLength": 1
    },
    "weight": {
      "default": 900,
      "type": "integer",
      "minimum": 100,
      "maximum": 1000
    }
  },
  "required": [
    "text",
    "width",
    "height",
    "maxSize",
    "font"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```

## suggest_magnifier

Spotlight a key feature for emphasis or readability. Convert a measured pixel crop to native magnifier fields using the dimensions of the image measured.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "crop": {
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
    "width": {
      "type": "number",
      "exclusiveMinimum": 0
    },
    "height": {
      "type": "number",
      "exclusiveMinimum": 0
    },
    "screenshotId": {
      "type": "string",
      "minLength": 1
    },
    "targetWidth": {
      "type": "number",
      "exclusiveMinimum": 0
    },
    "projectedCapture": {
      "description": "For tilted or 3D devices, supply the four projected corners of the original capture in panel canvas units, TL TR BR BL, after fit and rotation. Exclude the bezel. Returns an aligned position.",
      "type": "array",
      "prefixItems": [
        {
          "type": "object",
          "properties": {
            "x": {
              "type": "number"
            },
            "y": {
              "type": "number"
            }
          },
          "required": [
            "x",
            "y"
          ],
          "additionalProperties": false
        },
        {
          "type": "object",
          "properties": {
            "x": {
              "type": "number"
            },
            "y": {
              "type": "number"
            }
          },
          "required": [
            "x",
            "y"
          ],
          "additionalProperties": false
        },
        {
          "type": "object",
          "properties": {
            "x": {
              "type": "number"
            },
            "y": {
              "type": "number"
            }
          },
          "required": [
            "x",
            "y"
          ],
          "additionalProperties": false
        },
        {
          "type": "object",
          "properties": {
            "x": {
              "type": "number"
            },
            "y": {
              "type": "number"
            }
          },
          "required": [
            "x",
            "y"
          ],
          "additionalProperties": false
        }
      ],
      "items": false,
      "minItems": 4,
      "maxItems": 4
    }
  },
  "required": [
    "crop",
    "width",
    "height",
    "screenshotId",
    "targetWidth"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```

## open_design

Open a private 24-hour revision of a saved variant in one language. Optional replacement layout or gallery composition starts a new screenshot concept without saving. Graphics requires format. Returns compact element IDs and positions.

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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
                        "description": "Fields to set. Dot paths can edit a nested array entry such as richContent.content.0.content.0.text. A null value REMOVES that field: {backgroundGradient:null}, {shadow:null}, {iosPath:null}. For new screenshot and social graphic devices or frame changes, use model3D with a catalog modelId and finish. For a straight-on view set rotationX, rotationY and rotationZ to 0. A flat UI spotlight highlights a measured source region independently of the 3D device. When requested, phones can also use a calibrated handheld-<id> or its -mirrored variant from handheld_devices. Use variant3D 'none' for frameless UI. Use apple-watch or apple-watch-ultra for 3D watches. TV has a dedicated frame. Preserve existing Classic 2D frames on unrelated edits. Never create them via flat, left/right, old handheld presets, a bare device ID or clearing model3D. Asset fields: screenshot.path, illustration.path / logo.path, screen backgroundImage.storagePath, panoramaBackground.storagePath — relative project paths from upload_asset / list_assets."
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
    "variantId",
    "language",
    "projectId"
  ],
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "sessionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
        "minimum": 0,
        "maximum": 9007199254740991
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
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```

## edit_design

Apply a batch (set_headline groups stacked title nodes in reading order unless nodeId is given) to an unsaved revision and return a JPEG for affected screens. Positions are canvas anchors. Text fitting is estimated. Undo/redo selects the previous/next immutable revision. Fork from any revision to branch. Video supports scene and theme patches.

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
    "sessionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
                "minimum": 0,
                "maximum": 9007199254740991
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
                "minimum": 0,
                "maximum": 9007199254740991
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
                "minimum": 0,
                "maximum": 9007199254740991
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
                "minimum": 0,
                "maximum": 9007199254740991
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
                "minimum": 0,
                "maximum": 9007199254740991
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
                "minimum": 0,
                "maximum": 9007199254740991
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
                  "minimum": 0,
                  "maximum": 9007199254740991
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
                "type": "object",
                "propertyNames": {
                  "type": "string"
                },
                "additionalProperties": {}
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
                "minimum": 0,
                "maximum": 9007199254740991
              },
              "nodeId": {
                "type": "string",
                "minLength": 1
              },
              "changes": {
                "type": "object",
                "propertyNames": {
                  "type": "string"
                },
                "additionalProperties": {}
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
                "const": "reorder_screens"
              },
              "order": {
                "minItems": 1,
                "type": "array",
                "items": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 9007199254740991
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
                "minimum": 0,
                "maximum": 9007199254740991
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
                "minimum": 0,
                "maximum": 9007199254740991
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
                "minimum": 0,
                "maximum": 9007199254740991
              },
              "changes": {
                "type": "object",
                "propertyNames": {
                  "type": "string"
                },
                "additionalProperties": {}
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
                "const": "update_theme"
              },
              "changes": {
                "type": "object",
                "propertyNames": {
                  "type": "string"
                },
                "additionalProperties": {}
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
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "sessionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "sessionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "sessionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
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
        "minimum": 0,
        "maximum": 9007199254740991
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
            "format": "uuid",
            "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
          },
          "revision": {
            "type": "integer",
            "exclusiveMinimum": 0,
            "maximum": 9007199254740991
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
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false
}
```
