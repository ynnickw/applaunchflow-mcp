import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { fail, ok } from "./utils.js";

const optionalHttpUrl = z
  .string()
  .max(2048)
  .refine(
    (value) => value === "" || /^https?:\/\//i.test(value),
    "Links must be empty or start with http:// or https://",
  );

const pageLinksSchema = z
  .object({
    appStoreUrl: optionalHttpUrl.optional(),
    googlePlayUrl: optionalHttpUrl.optional(),
    websiteUrl: optionalHttpUrl.optional(),
    twitterUrl: optionalHttpUrl.optional(),
    instagramUrl: optionalHttpUrl.optional(),
    tiktokUrl: optionalHttpUrl.optional(),
    youtubeUrl: optionalHttpUrl.optional(),
    linkedinUrl: optionalHttpUrl.optional(),
    contactEmail: z.string().max(200).optional(),
  })
  .strict();

const websitePagesSchema = z
  .object({
    privacyPolicy: z.string().max(60_000).optional(),
    termsOfService: z.string().max(60_000).optional(),
    support: z.string().max(20_000).optional(),
    links: pageLinksSchema.optional(),
    seo: z
      .object({
        title: z.string().max(120).optional(),
        description: z.string().max(320).optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine(
    (value) => Object.values(value).some((entry) => entry !== undefined),
    "Provide at least one page, link, or SEO field",
  );

type WebsitePagesInput = z.infer<typeof websitePagesSchema>;

const websiteCustomPageSchema = z.strictObject({
  slug: z.string().max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().trim().min(1).max(120),
  markdown: z.string().trim().min(1).max(20_000),
});

const websiteRevisionSchema = z.iso.datetime({ offset: true });

/** Merges only the supplied fields, so other website sections stay untouched. */
export function mergeWebsitePages(
  document: Record<string, any>,
  pages: WebsitePagesInput,
): Record<string, any> {
  return {
    ...document,
    legal: {
      ...(document.legal || {}),
      ...(pages.privacyPolicy !== undefined
        ? { privacy: pages.privacyPolicy }
        : {}),
      ...(pages.termsOfService !== undefined
        ? { terms: pages.termsOfService }
        : {}),
      ...(pages.support !== undefined ? { support: pages.support } : {}),
    },
    links: {
      ...(document.links || {}),
      ...(pages.links || {}),
    },
    seo: {
      ...(document.seo || {}),
      ...(pages.seo || {}),
    },
  };
}

function websiteDocumentOrThrow(result: any): Record<string, any> {
  if (!result?.project?.document) {
    throw new Error(
      "No saved website exists for this variant. Create the website in the dashboard first.",
    );
  }
  return result.project.document;
}

export function registerWebsiteTools(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  const editorUrl = (projectId: string, variantId: string) => {
    const url = new URL("/website", client.credentials.baseUrl);
    url.searchParams.set("projectId", projectId);
    url.searchParams.set("variantId", variantId);
    return url.href;
  };

  server.registerTool(
    "get_website",
    {
      title: "Get Website",
      description:
        "Read a website draft, its custom Markdown pages, publication status, pending changes and updatedAt revision. Website design, domains and publishing stay in the dashboard.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        variantId: z.string().uuid(),
      }),
    },
    async ({ projectId, variantId }) => {
      try {
        const result = await client.getWebsite(projectId, variantId);
        return ok(
          {
            document: websiteDocumentOrThrow(result),
            updatedAt: result.project.updated_at,
            isPublished: result.project.is_published,
            publishedAt: result.project.published_at,
            hasUnpublishedChanges: result.project.has_unpublished_changes,
            editorUrl: editorUrl(projectId, variantId),
          },
          "Fetched website",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "save_website_pages",
    {
      title: "Save Website Pages",
      description:
        "Save the Privacy Policy, Terms, Support page, links and SEO fields of a saved website draft. Supply the inspected draft revision as expectedUpdatedAt to reject intervening changes. Reads the website first and merges the supplied fields if the draft has not changed. Empty strings clear a page or link. Review and publish in Website Studio.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        variantId: z.string().uuid(),
        expectedUpdatedAt: websiteRevisionSchema.optional(),
        pages: websitePagesSchema,
      }),
    },
    async ({ projectId, variantId, expectedUpdatedAt, pages }) => {
      try {
        const current = await client.getWebsite(projectId, variantId);
        const document = mergeWebsitePages(
          websiteDocumentOrThrow(current),
          pages,
        );
        const result = await client.updateWebsite({
          generationId: projectId,
          variantId,
          document,
          expectedUpdatedAt: expectedUpdatedAt ?? websiteRevisionSchema.parse(
            current.project.updated_at,
          ),
        });
        return ok(
          {
            savedFields: Object.keys(pages),
            updatedAt: result.project?.updated_at,
            editorUrl: editorUrl(projectId, variantId),
          },
          "Saved the website pages to the draft. Review and publish in Website Studio.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "save_website_custom_page",
    {
      title: "Save Custom Website Page",
      description:
        "Create or replace one Markdown page by URL slug on a saved website draft. Pass the saved website draft revision as expectedUpdatedAt. Review the draft in Website Studio and publish there.",
      inputSchema: z.strictObject({
        projectId: z.string().uuid(),
        variantId: z.string().uuid(),
        expectedUpdatedAt: websiteRevisionSchema,
        page: websiteCustomPageSchema,
      }),
    },
    async ({ projectId, variantId, expectedUpdatedAt, page }) => {
      try {
        const result = await client.updateWebsite({
          generationId: projectId,
          variantId,
          expectedUpdatedAt,
          customPage: page,
        });
        return ok(
          {
            slug: page.slug,
            updatedAt: result.project.updated_at,
            editorUrl: editorUrl(projectId, variantId),
          },
          "Saved the custom page to the website draft.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
}
