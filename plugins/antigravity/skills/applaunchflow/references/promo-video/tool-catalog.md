# promo-video tool catalog

Generated from the registered hosted MCP schema. Do not edit by hand; run `npm run sync:claude-catalogs`.

This is a reference, not a script to execute in order. Read only the tool needed for the task. The host's actual tool/input schema takes precedence if versions differ. Never call a tool hidden by the host, and never copy synthetic IDs into a real request.

## create_device_video

Saves a new Video variant in the selected project using its existing screenshots or recordings on a 3D device, without generating copy. Returns the variant ID and editor link. Optional replaceVariantId retires that existing variant after the new video saves and requires explicit user approval.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "description": "Project / generation UUID."
    },
    "deviceType": {
      "default": "phone",
      "type": "string",
      "enum": [
        "phone",
        "tablet",
        "desktop"
      ]
    },
    "deviceModelId": {
      "description": "Match deviceType. iPhone Duo is a phone and MacBook is desktop.",
      "type": "string",
      "enum": [
        "iphone-17-pro",
        "iphone-duo",
        "google-pixel-10-pro",
        "apple-watch",
        "apple-watch-ultra",
        "ipad-pro",
        "macbook-pro-14"
      ]
    },
    "selectedScreenshotPaths": {
      "description": "Screenshots in playback order. With no clips or selection, uses the first screenshot for the chosen device.",
      "minItems": 1,
      "maxItems": 10,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 512
      }
    },
    "recordings": {
      "description": "Recordings play before screenshots. Up to ten clips and screenshots combined.",
      "minItems": 1,
      "maxItems": 10,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "storagePath": {
            "type": "string",
            "minLength": 1,
            "maxLength": 512
          },
          "durationSeconds": {
            "anyOf": [
              {
                "type": "number",
                "exclusiveMinimum": 0,
                "maximum": 3600
              },
              {
                "type": "null"
              }
            ],
            "description": "Use the measured clip length when available, or null."
          }
        },
        "required": [
          "storagePath",
          "durationSeconds"
        ]
      }
    },
    "motion": {
      "description": "Preset for every scene. Duo folds and MacBook lid motions work on their matching devices.",
      "type": "string",
      "enum": [
        "hero-launch",
        "pivot-showcase",
        "slow-rotate",
        "drifting-tilt",
        "float",
        "glide-left",
        "glide-right",
        "tilt-in",
        "duo-unfold",
        "duo-flip",
        "duo-half-fold",
        "duo-fold-shut",
        "lid-open",
        "lid-turn",
        "lid-shut"
      ]
    },
    "customMotion": {
      "description": "Authored or generated device keyframes. Omit motion when using this.",
      "type": "object",
      "properties": {
        "label": {
          "type": "string",
          "maxLength": 80
        },
        "description": {
          "type": "string",
          "maxLength": 500
        },
        "keyframes": {
          "minItems": 2,
          "maxItems": 24,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              },
              "time": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "x": {
                "type": "number"
              },
              "y": {
                "type": "number"
              },
              "rotationX": {
                "type": "number"
              },
              "rotationY": {
                "type": "number"
              },
              "rotationZ": {
                "type": "number"
              },
              "scale": {
                "type": "number"
              },
              "lidOpen": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "easing": {
                "type": "string",
                "enum": [
                  "linear",
                  "ease-in",
                  "ease-out",
                  "ease-in-out"
                ]
              }
            },
            "required": [
              "id",
              "time",
              "x",
              "y",
              "rotationX",
              "rotationY",
              "rotationZ",
              "scale",
              "easing"
            ]
          }
        }
      },
      "required": [
        "label",
        "keyframes"
      ]
    },
    "previewFormat": {
      "type": "string",
      "enum": [
        "appStore:default",
        "appStore:duo",
        "appStore:6.9",
        "appStore:6.7",
        "appStore:6.5",
        "appStore:6.3",
        "ipad:12.9",
        "ipad:11",
        "ipad:13",
        "social:9:16",
        "social:1:1",
        "social:16:9",
        "social:4:3",
        "creative:header",
        "creative:search"
      ]
    },
    "replaceVariantId": {
      "description": "Existing Video variant to replace only after explicit user approval.",
      "type": "string",
      "format": "uuid"
    },
    "idempotencyKey": {
      "description": "Reuse the same key when retrying an uncertain creation.",
      "type": "string",
      "pattern": "^[A-Za-z0-9._:-]{8,128}$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

## generate_promo_video_motion

Drafts device-motion keyframes from a prompt for a new device-only video or a compatible saved scene. Returns the motion without saving a video.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "description": "Project / generation UUID."
    },
    "prompt": {
      "type": "string",
      "minLength": 3,
      "maxLength": 600
    },
    "deviceKind": {
      "type": "string",
      "enum": [
        "phone",
        "tablet",
        "laptop"
      ],
      "description": "Use phone for iPhone Duo and laptop for MacBook."
    }
  },
  "required": [
    "projectId",
    "prompt",
    "deviceKind"
  ]
}
```

## generate_promo_video

Starts or reuses background preparation of three transient promo-video scene/config candidates and returns the embedded picker or its URL. The picker updates when preparation finishes. Only an explicitly selected candidate becomes a saved variant. Optional replaceVariantId enables replacement after the new selection saves; selectedScreenshotPaths restricts candidate inputs.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "description": "Project / generation UUID."
    },
    "message": {
      "description": "Optional creative direction applied to all three candidates.",
      "type": "string"
    },
    "replaceVariantId": {
      "description": "Existing promo-video variant to replace after the user chooses a candidate. Only provide with explicit user approval.",
      "type": "string",
      "format": "uuid"
    },
    "selectedScreenshotPaths": {
      "description": "Optional project-relative screenshot paths (1–10) from list_source_screenshots, in story order. They must match deviceType (phone → mobile/…, tablet → tablet/…, desktop → desktop/…).",
      "minItems": 1,
      "maxItems": 10,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1
      }
    },
    "deviceType": {
      "description": "Device the video shows: phone (default; iPhone or Pixel by platform), tablet (iPad Pro, iPad App Store formats) or desktop (MacBook, 16:9). Uses that device's uploaded screenshots.",
      "type": "string",
      "enum": [
        "phone",
        "tablet",
        "desktop"
      ]
    },
    "selectedScreenshotIndices": {
      "description": "Legacy screenshot positions. Prefer selectedScreenshotPaths.",
      "minItems": 1,
      "maxItems": 10,
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 0
      }
    }
  },
  "required": [
    "projectId"
  ]
}
```

## apply_promo_video_candidate

Saves the specified prepared promo-video candidate as a variant and returns its editor link. When replaceVariantId is supplied, the prior variant is retired only after the new variant saves successfully.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "candidateKey": {
      "type": "string",
      "pattern": "^[a-f0-9]{64}$"
    },
    "candidateId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "replaceVariantId": {
      "description": "Existing promo-video variant to delete after saving the selected candidate. Only provide when the user explicitly approved replacing that variant.",
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "projectId",
    "candidateKey",
    "candidateId"
  ]
}
```

## clear_promo_video

Clears the specified promo-video variant's saved configuration. This removes its current video content rather than creating a new variant.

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
    }
  },
  "required": [
    "projectId"
  ]
}
```

## review_promo_video

Renders on-device review frames for a saved promo video (strip, scenes, or transition) or generates an unsaved read-only motion plan proposal with preview frames. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "mode": {
      "default": "review",
      "type": "string",
      "enum": [
        "review",
        "plan_motion"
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
    "reviewKind": {
      "type": "string",
      "enum": [
        "strip",
        "scenes",
        "transition"
      ]
    },
    "scenes": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 0
      }
    },
    "transitionIndex": {
      "type": "integer",
      "minimum": 0
    },
    "previewFormat": {
      "type": "string"
    },
    "goal": {
      "type": "string"
    },
    "intensity": {
      "type": "string",
      "enum": [
        "subtle",
        "balanced",
        "dynamic"
      ]
    },
    "speed": {
      "type": "number"
    }
  },
  "required": [
    "projectId"
  ],
  "additionalProperties": false
}
```

## preview_promo_video

Renders one frame of a saved promo video as PNG for inspection. Selection supports a visible scene index plus relative position, or an absolute 30-fps frame. Defaults to the video's preview format. Unsaved changes are not included. Does not consume export allowance or modify the design.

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
    "language": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16,
      "description": "Language code of the promo-video translation (e.g. 'de'). Omit for the source language. get_promo_video lists availableLanguages."
    },
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 99
    },
    "at": {
      "type": "number",
      "minimum": 0,
      "maximum": 1
    },
    "frame": {
      "type": "integer",
      "minimum": 0
    },
    "format": {
      "description": "category:size — appStore:{default,duo,6.9,6.7,6.5,6.3}, ipad:{13,12.9,11}, social:{9:16,1:1,16:9,4:3}, creative:{header,search}.",
      "type": "string"
    },
    "scale": {
      "description": "Output size relative to the full format (default 0.5).",
      "type": "number",
      "minimum": 0.1,
      "maximum": 1
    }
  },
  "required": [
    "projectId"
  ]
}
```

## export_promo_video

Starts an MP4 or WebM render of a saved video variant and language under 30 seconds. An accepted job uses one API export allowance and returns exportId. The saved design stays intact. Transparent backgrounds require social WebM. Reuse the same idempotencyKey for retries of the same export.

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
    "language": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16,
      "description": "Language code of the promo-video translation (e.g. 'de'). Omit for the source language. get_promo_video lists availableLanguages."
    },
    "category": {
      "type": "string",
      "enum": [
        "appStore",
        "ipad",
        "social",
        "creative"
      ]
    },
    "size": {
      "type": "string"
    },
    "format": {
      "type": "string",
      "enum": [
        "mp4",
        "webm"
      ]
    },
    "quality": {
      "type": "string",
      "enum": [
        "720p",
        "1080p"
      ]
    },
    "transparentBackground": {
      "description": "Render with alpha. Requires a social WebM export.",
      "type": "boolean"
    },
    "idempotencyKey": {
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "description": "Unique per intended export; reuse on retries."
    }
  },
  "required": [
    "projectId",
    "idempotencyKey"
  ]
}
```
