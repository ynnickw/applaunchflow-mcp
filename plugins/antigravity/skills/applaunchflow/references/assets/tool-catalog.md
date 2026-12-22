# assets tool catalog

Generated from the registered hosted MCP schema. Do not edit by hand; run `npm run sync:claude-catalogs`.

This is a reference, not a script to execute in order. Read only the tool needed for the task. The host's actual tool/input schema takes precedence if versions differ. Never call a tool hidden by the host, and never copy synthetic IDs into a real request.

## browse_assets

Show the interactive asset library for browsing or uploading files. Upload requires an explicit action.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "offset": {
      "type": "integer",
      "minimum": 0,
      "maximum": 100000
    }
  },
  "required": [
    "projectId"
  ]
}
```

## list_media

Lists project assets, source screenshots, screenshot folders, shared or project illustrations, available font families, or uploaded video recordings. Select kind to choose which library to inspect. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "kind": {
      "type": "string",
      "enum": [
        "assets",
        "source_screenshots",
        "folders",
        "illustrations",
        "fonts",
        "recordings"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "offset": {
      "type": "integer",
      "minimum": 0,
      "maximum": 100000
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 200
    },
    "source": {
      "type": "string",
      "enum": [
        "shared",
        "project"
      ]
    },
    "category": {
      "type": "string"
    },
    "search": {
      "type": "string"
    },
    "style": {
      "type": "string"
    },
    "librarySource": {
      "type": "string"
    },
    "query": {
      "type": "string"
    },
    "includeMetadata": {
      "type": "boolean"
    }
  },
  "required": [
    "kind"
  ],
  "additionalProperties": false
}
```

## upload_screenshots

Uploads screenshot images to a project from HTTPS URLs or base64 data; local files are supported only by the npm/stdio transport. Results identify completed and failed files. Overwrite mode changes the bytes at existing paths and can affect saved designs that reference those paths.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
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
    "sources": {
      "minItems": 1,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "url": {
            "type": "string",
            "format": "uri"
          },
          "base64": {
            "type": "string"
          },
          "filename": {
            "type": "string"
          }
        }
      }
    },
    "overwrite": {
      "description": "Explicit opt-in: replace same-name screenshot bytes in place, updating ALL designs bound to that path. Previous bytes are backed up. Reload open editors afterwards.",
      "type": "boolean"
    },
    "targetPath": {
      "description": "Exact existing relative path to overwrite when legacy filenames are ambiguous. Requires overwrite=true and exactly one source.",
      "type": "string"
    },
    "folderId": {
      "description": "Existing screenshot folder in this device/platform scope. Assign each uploaded file to it; never changes saved designs.",
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "projectId",
    "deviceType",
    "platform",
    "sources"
  ]
}
```

## upload_asset

Uploads one illustration, logo, background, panorama, font, recording, image, video or audio asset. Maximum 25 MB per file. HTTPS URLs and base64 data are supported; local paths are npm/stdio-only. Returns a project-relative storage path and available media metadata. Font registration is enabled by default. Upload alone does not apply an asset to a design or change the project icon.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "fileType": {
      "type": "string",
      "enum": [
        "illustration",
        "logo",
        "panorama",
        "background",
        "font",
        "recording-library",
        "mockup-media",
        "promo-media"
      ],
      "description": "Use recording-library for device-only screen recordings (mockup-media is a legacy alias), promo-media for video/audio footage, font for TTF/OTF/WOFF/WOFF2, or choose background for a screen backdrop, panorama for a continuous strip, illustration for movable artwork and logo for a logo. Use list_video_recordings with includeMetadata to check a recording for cloud rendering."
    },
    "source": {
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "format": "uri"
        },
        "base64": {
          "type": "string"
        },
        "filename": {
          "type": "string"
        }
      },
      "description": "Use an HTTPS URL, base64 with a filename, or a local file path for npm/stdio."
    },
    "registerFont": {
      "description": "Font uploads only (default true): add the file to the project's custom fonts (metadata.customFonts) like the editor's font upload. Family, weight and style come from the filename (e.g. Inter-BoldItalic.ttf).",
      "type": "boolean"
    },
    "fontFamily": {
      "description": "Font uploads only: family name to register instead of the one derived from the filename. Upload each weight file with the same fontFamily.",
      "type": "string",
      "minLength": 1,
      "maxLength": 100
    }
  },
  "required": [
    "projectId",
    "fileType",
    "source"
  ]
}
```

## view_screenshot

Returns the image pixels of a project screenshot identified by its project-relative path. Read-only.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "description": "The project UUID."
    },
    "path": {
      "type": "string",
      "description": "Relative screenshot path (e.g. 'mobile/ios/1234-IMG.PNG') from list_source_screenshots, list_assets, or the layout's screenshot.path field."
    }
  },
  "required": [
    "projectId",
    "path"
  ]
}
```

## replace_asset

Globally replaces an asset, updates its saved-design references and permanently deletes the old storage object. The replacement affects every referenced design and cannot be undone.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "path": {
      "type": "string",
      "minLength": 1,
      "maxLength": 1024
    },
    "replacementPath": {
      "type": "string",
      "minLength": 1,
      "maxLength": 1024
    }
  },
  "required": [
    "projectId",
    "path",
    "replacementPath"
  ]
}
```

## delete_assets

Permanently removes the specified asset records and storage objects. Saved-design references block deletion. This action cannot be undone.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "paths": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 1024
      }
    }
  },
  "required": [
    "projectId",
    "paths"
  ]
}
```

## manage_asset_folder

Creates, renames, deletes, binds locales on, or moves screenshots between device- and platform-scoped asset folders without altering storage paths or saved designs.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "create",
        "rename",
        "delete",
        "set_locale",
        "move"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "folderId": {
      "anyOf": [
        {
          "type": "string",
          "format": "uuid"
        },
        {
          "type": "null"
        }
      ]
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 60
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
    "locale": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$"
        },
        {
          "type": "null"
        }
      ]
    },
    "paths": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 1024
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

## search_stock_photos

Searches Pexels or Unsplash for existing photos and returns preview metadata and import inputs. Does not upload a photo or modify a design.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "provider": {
      "default": "pexels",
      "type": "string",
      "enum": [
        "pexels",
        "unsplash"
      ]
    },
    "query": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "orientation": {
      "description": "portrait suits a single phone screen; landscape a panorama across screens.",
      "type": "string",
      "enum": [
        "landscape",
        "portrait",
        "square"
      ]
    },
    "page": {
      "type": "integer",
      "minimum": 1
    },
    "perPage": {
      "type": "integer",
      "minimum": 1,
      "maximum": 30
    }
  },
  "required": [
    "query"
  ]
}
```

## import_stock_photo

Imports a selected Pexels or Unsplash photo into project storage and returns its relative path and photographer attribution. Does not apply the image to a design. Attribution is part of the imported asset metadata.

Input schema:

```json
{
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid"
    },
    "provider": {
      "type": "string",
      "enum": [
        "pexels",
        "unsplash"
      ]
    },
    "importInput": {
      "type": "object",
      "description": "The importInput object of one search_stock_photos result."
    }
  },
  "required": [
    "projectId",
    "provider",
    "importInput"
  ]
}
```
