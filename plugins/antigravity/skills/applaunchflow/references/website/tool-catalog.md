# website tool catalog

Generated from the registered hosted MCP schema. Do not edit by hand; run `npm run sync:claude-catalogs`.

This is a reference, not a script to execute in order. Read only the tool needed for the task. The host's actual tool/input schema takes precedence if versions differ. Never call a tool hidden by the host, and never copy synthetic IDs into a real request.

## get_website

Read the draft and revision, inspect available assets or studio options (section for field schema or handhelds), check a slug and replacement before publication, or read 30-day analytics and project-wide signup totals. Draft, analytics and preflight require a website variant.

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
    "view": {
      "default": "draft",
      "type": "string",
      "enum": [
        "draft",
        "options",
        "assets",
        "preflight",
        "analytics",
        "waitlist_count"
      ]
    },
    "section": {
      "type": "string",
      "enum": [
        "launch",
        "theme",
        "hero",
        "features",
        "showcase",
        "cta",
        "links",
        "seo",
        "legal",
        "customPages",
        "translations",
        "handheld",
        "richText",
        "richTextMobile",
        "mobileText",
        "uiText",
        "sectionOrder",
        "showNativeInstallBanners",
        "sourceLanguage"
      ]
    },
    "slug": {
      "type": "string",
      "minLength": 3,
      "maxLength": 40
    }
  },
  "required": [
    "projectId"
  ],
  "additionalProperties": false
}
```

## save_website_pages

Save the Privacy Policy, Terms, Support page, links and SEO fields of a saved website draft. Supply the inspected draft revision as expectedUpdatedAt to reject intervening changes. Reads the website first and merges the supplied fields if the draft has not changed. Empty strings clear a page or link. Changes remain in the draft.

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
    "expectedUpdatedAt": {
      "type": "string",
      "format": "date-time",
      "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"
    },
    "pages": {
      "type": "object",
      "properties": {
        "privacyPolicy": {
          "type": "string",
          "maxLength": 60000
        },
        "termsOfService": {
          "type": "string",
          "maxLength": 60000
        },
        "support": {
          "type": "string",
          "maxLength": 20000
        },
        "links": {
          "type": "object",
          "properties": {
            "appStoreUrl": {
              "type": "string",
              "maxLength": 2048
            },
            "googlePlayUrl": {
              "type": "string",
              "maxLength": 2048
            },
            "websiteUrl": {
              "type": "string",
              "maxLength": 2048
            },
            "twitterUrl": {
              "type": "string",
              "maxLength": 2048
            },
            "instagramUrl": {
              "type": "string",
              "maxLength": 2048
            },
            "tiktokUrl": {
              "type": "string",
              "maxLength": 2048
            },
            "youtubeUrl": {
              "type": "string",
              "maxLength": 2048
            },
            "linkedinUrl": {
              "type": "string",
              "maxLength": 2048
            },
            "contactEmail": {
              "type": "string",
              "maxLength": 200
            }
          },
          "additionalProperties": false
        },
        "seo": {
          "type": "object",
          "properties": {
            "title": {
              "type": "string",
              "maxLength": 120
            },
            "description": {
              "type": "string",
              "maxLength": 320
            }
          },
          "additionalProperties": false
        }
      },
      "additionalProperties": false
    }
  },
  "required": [
    "projectId",
    "variantId",
    "pages"
  ]
}
```

## save_website_custom_page

Create or replace one Markdown page by URL slug on a saved website draft. Provide the saved website draft revision as expectedUpdatedAt. Saving does not publish.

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
    "expectedUpdatedAt": {
      "type": "string",
      "format": "date-time",
      "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"
    },
    "page": {
      "type": "object",
      "properties": {
        "slug": {
          "type": "string",
          "maxLength": 60,
          "pattern": "^[a-z0-9]+(?:-[a-z0-9]+)*$"
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "markdown": {
          "type": "string",
          "minLength": 1,
          "maxLength": 20000
        }
      },
      "required": [
        "slug",
        "title",
        "markdown"
      ],
      "additionalProperties": false
    }
  },
  "required": [
    "projectId",
    "variantId",
    "expectedUpdatedAt",
    "page"
  ],
  "additionalProperties": false
}
```

## generate_website

Create a new unpublished variant using app metadata, an optional creative brief, ordered phone uploads and optional rendered gallery images. Uses generation resources. Does not replace a variant.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "creativeBrief": {
      "type": "string",
      "maxLength": 500
    },
    "screenshotPaths": {
      "minItems": 1,
      "maxItems": 8,
      "type": "array",
      "items": {
        "type": "string",
        "format": "starts_with",
        "pattern": "^mobile\\/.*"
      }
    },
    "galleryScreenshotPaths": {
      "minItems": 1,
      "maxItems": 12,
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "screenshotVariantId": {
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

## update_website

Merge only supplied fields into a reviewed draft. Nested objects merge, arrays replace in full and null resets optional fields. Use the studio options view for exact section schemas. Saving never publishes.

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
    "expectedUpdatedAt": {
      "type": "string",
      "format": "date-time",
      "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"
    },
    "patch": {
      "type": "object",
      "properties": {
        "launch": {
          "type": "object",
          "description": "stage live, soon (waitlist) or beta, template showcase, minimal or bento, action, release, betaUrl, video or videoPath, rating, review, author, handheld, magnify, faq."
        },
        "theme": {
          "type": "object",
          "description": "fontFamily, paletteMode v1/v2 and paletteOptions with primary, secondary, accent, text, textSecondary colors."
        },
        "hero": {
          "type": "object",
          "description": "Text, store badges, screenshotPath, optional companion, deviceModelId, deviceFinish, devicePose in radians, devicePosition, deviceScale and mobile overrides."
        },
        "features": {
          "type": "object",
          "description": "story, stack or deck layout, items and screenshotPaths. Supply the full ordered list to replace an array."
        },
        "showcase": {
          "type": "object",
          "description": "marquee or grid layout, source raw or layouts and ordered screenshotPaths."
        },
        "cta": {
          "type": "object"
        },
        "links": {
          "type": "object"
        },
        "seo": {
          "type": "object"
        },
        "legal": {
          "type": "object"
        },
        "sectionOrder": {
          "minItems": 4,
          "maxItems": 4,
          "type": "array",
          "items": {
            "type": "string",
            "enum": [
              "hero",
              "features",
              "showcase",
              "cta"
            ]
          }
        },
        "showNativeInstallBanners": {
          "type": "boolean"
        },
        "customPages": {
          "type": "array",
          "items": {
            "type": "object"
          }
        },
        "richText": {
          "type": "object"
        },
        "mobileText": {
          "type": "object"
        },
        "richTextMobile": {
          "type": "object"
        },
        "uiText": {
          "type": "object"
        },
        "translations": {
          "type": "object"
        },
        "sourceLanguage": {
          "type": "string"
        }
      },
      "additionalProperties": false
    }
  },
  "required": [
    "projectId",
    "variantId",
    "expectedUpdatedAt",
    "patch"
  ],
  "additionalProperties": false
}
```

## translate_website

Translate from the saved source language and save successful locales at the reviewed revision. Existing target translations can be replaced. Reports partial failures and consumes translation allowance.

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
    "expectedUpdatedAt": {
      "type": "string",
      "format": "date-time",
      "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"
    },
    "sourceLanguage": {
      "type": "string",
      "minLength": 2,
      "maxLength": 32
    },
    "targetLanguages": {
      "minItems": 1,
      "maxItems": 40,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 2,
        "maxLength": 32
      }
    }
  },
  "required": [
    "projectId",
    "variantId",
    "expectedUpdatedAt",
    "sourceLanguage",
    "targetLanguages"
  ],
  "additionalProperties": false
}
```

## manage_website_preview

Issue or revoke the owner’s private preview link. Issuing replaces the previous link. Anyone with the URL can view this revision for up to 30 minutes.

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
    "action": {
      "type": "string",
      "enum": [
        "issue",
        "revoke"
      ]
    },
    "confirm": {
      "type": "boolean",
      "const": true,
      "description": "Only after explicit approval of this action and its target."
    }
  },
  "required": [
    "projectId",
    "variantId",
    "action",
    "confirm"
  ],
  "additionalProperties": false
}
```

## publish_website

Change a public website after reviewing its revision, slug and any replacement. Publishing requires slug. If another variant is live, supply the exact approved replacement website ID. Unpublishing takes this site offline.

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
    "expectedUpdatedAt": {
      "type": "string",
      "format": "date-time",
      "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"
    },
    "action": {
      "type": "string",
      "enum": [
        "publish",
        "unpublish"
      ]
    },
    "slug": {
      "type": "string",
      "minLength": 3,
      "maxLength": 40
    },
    "replaceId": {
      "type": "string",
      "format": "uuid"
    },
    "confirm": {
      "type": "boolean",
      "const": true,
      "description": "Only after explicit approval of this action and its target."
    }
  },
  "required": [
    "projectId",
    "variantId",
    "expectedUpdatedAt",
    "action",
    "confirm"
  ],
  "additionalProperties": false
}
```

## manage_website_domain

Check DNS instructions or connect/disconnect an approved domain. Inspect search verification before setting or clearing a Google HTML token for the exact live origin. DNS changes at the registrar remain external.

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
    "action": {
      "type": "string",
      "enum": [
        "status",
        "connect",
        "disconnect",
        "search_status",
        "set_verification",
        "clear_verification"
      ]
    },
    "domain": {
      "type": "string",
      "minLength": 1,
      "maxLength": 253
    },
    "includeForwarding": {
      "type": "boolean"
    },
    "origin": {
      "type": "string",
      "maxLength": 300,
      "format": "uri"
    },
    "token": {
      "type": "string",
      "minLength": 1,
      "maxLength": 512
    },
    "confirm": {
      "type": "boolean",
      "const": true,
      "description": "Only after explicit approval of this action and its target."
    }
  },
  "required": [
    "projectId",
    "variantId",
    "action"
  ],
  "additionalProperties": false
}
```

## list_website_signups

Owner-only paginated email addresses and signup dates across a project's variants. Use only when individual entries are requested. Aggregate counts are available separately.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "q": {
      "type": "string",
      "minLength": 1,
      "maxLength": 254
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9999999
    }
  },
  "required": [
    "projectId"
  ],
  "additionalProperties": false
}
```

## remove_website_signup

Remove one approved email address from the project-wide waitlist across all website variants.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "email": {
      "type": "string",
      "minLength": 1,
      "maxLength": 254
    },
    "confirm": {
      "type": "boolean",
      "const": true,
      "description": "Only after explicit approval of this action and its target."
    }
  },
  "required": [
    "projectId",
    "email",
    "confirm"
  ],
  "additionalProperties": false
}
```

## manage_website_campaigns

List branded campaign URLs and redirect counts for a published site, or create or remove a campaign by slug. Tracking requires Unlimited. Removing a campaign deletes its counts. Redirects are not installs.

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
    "action": {
      "type": "string",
      "enum": [
        "list",
        "create",
        "remove"
      ]
    },
    "slug": {
      "type": "string",
      "maxLength": 48,
      "pattern": "^[a-z0-9]+(?:-[a-z0-9]+)*$"
    },
    "confirm": {
      "type": "boolean",
      "const": true,
      "description": "Only after explicit approval of this action and its target."
    }
  },
  "required": [
    "projectId",
    "variantId",
    "action"
  ],
  "additionalProperties": false
}
```

## manage_website_visibility

Check sitemap URLs, indexing, search queries and clicks from a linked Search Console account. Sync resubmits the sitemap and checks pages. Suggest generates draft SEO ideas without saving. Disconnect removes the connection. Connect Google in Website Studio.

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
    "action": {
      "type": "string",
      "enum": [
        "status",
        "sync",
        "suggest",
        "disconnect"
      ]
    },
    "confirm": {
      "type": "boolean",
      "const": true,
      "description": "Only after explicit approval of this action and its target."
    }
  },
  "required": [
    "projectId",
    "variantId",
    "action"
  ],
  "additionalProperties": false
}
```
