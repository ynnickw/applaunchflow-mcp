import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { fail, ok } from "./utils.js";

const providerSchema = z.enum(["pexels", "unsplash"]);

interface StockSearchPhoto {
  id: number | string;
  width: number;
  height: number;
  photographer: string;
  photographerUrl: string;
  pexelsUrl?: string;
  unsplashUrl?: string;
  downloadLocation?: string;
  alt?: string | null;
  avgColor?: string | null;
  src: { original: string; small?: string; tiny?: string; medium?: string };
}

/** The exact import input for one search result; pass it back unchanged. */
function importInput(provider: "pexels" | "unsplash", photo: StockSearchPhoto) {
  return provider === "pexels"
    ? {
        imageUrl: photo.src.original,
        pexelsId: photo.id,
        photographer: photo.photographer,
        photographerUrl: photo.photographerUrl,
        pexelsUrl: photo.pexelsUrl,
      }
    : {
        imageUrl: photo.src.original,
        unsplashId: String(photo.id),
        photographer: photo.photographer,
        photographerUrl: photo.photographerUrl,
        unsplashUrl: photo.unsplashUrl,
        downloadLocation: photo.downloadLocation,
      };
}

export const STOCK_PHOTO_USAGE =
  "Use compose_screenshot_layout for drafts, transform_layout for saved screenshots or transform_graphics for social graphics. " +
  "Panorama operation: {type:'update_node', target:{nodeType:'panoramaBackground'}, changes:{imageUrl:<path>, storagePath:<path>, attribution}}. " +
  "Use changes.screenIds for selected screen IDs. Screen images and gradients take priority. " +
  "Single screen: {type:'update_node', target:{nodeType:'screen',screens:[i]}, changes:{backgroundImage:{url:<path>, storagePath:<path>, attribution}}}. Keep attribution.";

export function registerStockPhotoTools(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  server.registerTool(
    "search_stock_photos",
    {
      title: "Search Stock Photos",
      description:
        "Searches Pexels or Unsplash for existing photos and returns preview metadata and import inputs. Does not upload a photo or modify a design.",
      inputSchema: z.object({
        provider: providerSchema.default("pexels"),
        query: z.string().trim().min(1).max(200),
        orientation: z
          .enum(["landscape", "portrait", "square"])
          .optional()
          .describe(
            "portrait suits a single phone screen; landscape a panorama across screens.",
          ),
        page: z.number().int().min(1).optional(),
        perPage: z.number().int().min(1).max(30).optional(),
      }),
    },
    async ({ provider, query, orientation, page, perPage }) => {
      try {
        const result = await client.searchStockPhotos(provider, {
          query,
          orientation:
            provider === "unsplash" && orientation === "square"
              ? "squarish"
              : orientation,
          page,
          per_page: perPage,
        });
        const photos = ((result.photos ?? []) as StockSearchPhoto[]).map(
          (photo) => ({
            id: photo.id,
            width: photo.width,
            height: photo.height,
            alt: photo.alt ?? null,
            avgColor: photo.avgColor ?? null,
            photographer: photo.photographer,
            previewUrl: photo.src.small ?? photo.src.medium ?? photo.src.tiny,
            importInput: importInput(provider, photo),
          }),
        );
        return ok(
          {
            provider,
            total: result.total,
            page: result.page,
            hasMore: result.hasMore,
            photos,
          },
          `Found ${photos.length} ${provider} photos`,
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "import_stock_photo",
    {
      title: "Import Stock Photo",
      description:
        "Imports a selected Pexels or Unsplash photo into project storage and returns its relative path and photographer attribution. Does not apply the image to a design. Attribution is part of the imported asset metadata.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        provider: providerSchema,
        importInput: z
          .record(z.string(), z.unknown())
          .describe(
            "The importInput object of one search_stock_photos result.",
          ),
      }),
    },
    async ({ projectId, provider, importInput: input }) => {
      try {
        const imported = await client.importStockPhoto(provider, {
          ...input,
          projectId,
        });
        return ok(
          {
            path: imported.path,
            url: imported.url,
            attribution: imported.attribution,
            usage: STOCK_PHOTO_USAGE,
          },
          "Imported stock photo into the project",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
}
