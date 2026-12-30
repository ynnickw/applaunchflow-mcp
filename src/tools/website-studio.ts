import { creativeBriefSchema } from "../contracts/index.js";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { ToolInputError } from "../telemetry.js";
import { fail, ok } from "./utils.js";

const project = { projectId: z.uuid() };
const site = { ...project, variantId: z.uuid() };
const revision = {
  ...site,
  expectedUpdatedAt: z.iso.datetime({ offset: true }),
};
const slug = z.string().trim().toLowerCase().min(3).max(40);
const confirm = z
  .literal(true)
  .describe("Only after explicit approval of this action and its target.");
const fields = z.record(z.string(), z.unknown());
const section = z.enum([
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
  "sourceLanguage",
]);
const change = z
  .strictObject({
    launch: fields
      .describe(
        "stage live, soon (waitlist) or beta, template showcase, minimal or bento, action, release, betaUrl, video or videoPath, rating, review, author, handheld, magnify, faq.",
      )
      .optional(),
    theme: fields
      .describe(
        "fontFamily, paletteMode v1/v2 and paletteOptions with primary, secondary, accent, text, textSecondary colors.",
      )
      .optional(),
    hero: fields
      .describe(
        "Text, store badges, screenshotPath, optional companion, deviceModelId, deviceFinish, devicePose in radians, devicePosition, deviceScale and mobile overrides.",
      )
      .optional(),
    features: fields
      .describe(
        "story, stack or deck layout, items and screenshotPaths. Supply the full ordered list to replace an array.",
      )
      .optional(),
    showcase: fields
      .describe(
        "marquee or grid layout, source raw or layouts and ordered screenshotPaths.",
      )
      .optional(),
    cta: fields.optional(),
    links: fields.optional(),
    seo: fields.optional(),
    legal: fields.optional(),
    sectionOrder: z
      .array(z.enum(["hero", "features", "showcase", "cta"]))
      .length(4)
      .optional(),
    showNativeInstallBanners: z.boolean().optional(),
    customPages: z.array(fields).optional(),
    richText: fields.optional(),
    mobileText: fields.optional(),
    richTextMobile: fields.optional(),
    uiText: fields.optional(),
    translations: fields.optional(),
    sourceLanguage: z.string().optional(),
  })
  .refine((x) => Object.keys(x).length > 0, "Supply at least one change.");
function invalid(message: string): never {
  throw new ToolInputError("INVALID_TOOL_INPUT", message);
}
type Target = { projectId: string; variantId: string };
const target = ({ projectId, variantId }: Target) => ({
  generationId: projectId,
  variantId,
});
type SiteRecord = {
  id: string;
  variant_id: string;
  slug: string | null;
  custom_domain: string | null;
  custom_domain_status: string | null;
  custom_domain_alias?: string | null;
  updated_at: string;
  is_published: boolean;
  published_at: string | null;
  has_unpublished_changes: boolean;
  document: Record<string, unknown>;
};
type Save = { project: SiteRecord };
const state = (p: SiteRecord) => ({
  websiteId: p.id,
  variantId: p.variant_id,
  slug: p.slug,
  customDomain: p.custom_domain,
  domainStatus: p.custom_domain_status,
  forwardingDomain: p.custom_domain_alias,
  updatedAt: p.updated_at,
  isPublished: p.is_published,
  publishedAt: p.published_at,
  hasUnpublishedChanges: p.has_unpublished_changes,
});

export function registerWebsiteStudio(
  server: McpServer,
  client: AppLaunchFlowClient,
) {
  const base = "/api/v1/website/";
  const get = <T = unknown>(
    path: string,
    query: Record<string, string | number | undefined>,
  ) => client.requestJson<T>(base + path, { query });
  const post = <T = unknown>(path: string, body: unknown, method = "POST") =>
    client.requestJson<T>(base + path, { method, body, timeoutMs: 300000 });
  const editor = (projectId: string, variantId: string) =>
    new URL(
      "/website?" + new URLSearchParams({ projectId, variantId }),
      client.credentials.baseUrl,
    ).href;
  const saved = (projectId: string, p: SiteRecord) => ({
    ...state(p),
    editorUrl: editor(projectId, p.variant_id),
  });
  const current = async (args: Target & { expectedUpdatedAt?: string }) => {
    const data = await client.getWebsite(args.projectId, args.variantId);
    if (!data?.project?.document)
      invalid(
        "No draft for this website variant. Generate a website or choose an existing variant.",
      );
    if (
      args.expectedUpdatedAt &&
      data.project.updated_at !== args.expectedUpdatedAt
    )
      invalid(
        "The website draft changed. Read the current revision and reconcile your changes.",
      );
    return data;
  };
  const preflight = async (
    args: Target,
    requestedSlug?: string,
    expectedUpdatedAt?: string,
  ) => {
    const { project: p, context } = await current({
      ...args,
      expectedUpdatedAt,
    });
    const address = requestedSlug ?? p.slug;
    const [{ replace }, availability] = await Promise.all([
      get<{
        replace: Array<{
          id: string;
          slug: string;
          custom_domain: string | null;
        }>;
      }>("audience", { ...target(args), preflight: "1" }),
      address
        ? get<{ available: boolean; reason?: string }>("slug", {
            generationId: args.projectId,
            slug: address,
            websiteId: p.id,
          })
        : null,
    ]);
    const doc = p.document;
    const stage = doc.launch?.stage ?? "live";
    const checks: string[] = [];
    const safe = (url: string) => {
      try {
        const u = new URL(url);
        return u.protocol === "https:" && !u.username && !u.password;
      } catch {
        return false;
      }
    };
    const apple = stage === "live" && doc.hero?.showAppStoreBadge;
    const google = stage === "live" && doc.hero?.showGooglePlayBadge;
    const storeLinks = context?.storeLinks;
    if (stage === "live" && !apple && !google)
      checks.push("Both store badges are hidden.");
    if (apple && !safe(storeLinks?.appStore))
      checks.push("The App Store badge needs an HTTPS destination.");
    if (google && !safe(storeLinks?.googlePlay))
      checks.push("The Google Play badge needs an HTTPS destination.");
    if (stage !== "live" && !doc.hero?.enabled && !doc.cta?.enabled)
      checks.push(
        "Enable the hero or call to action to show the " +
          (stage === "soon" ? "waitlist." : "beta link."),
      );
    if (stage === "beta" && !safe(doc.launch?.betaUrl))
      checks.push("Add an HTTPS beta destination.");
    if (!doc.legal?.privacy?.trim())
      checks.push("Review the missing privacy policy.");
    if (!doc.legal?.support?.trim()) checks.push("Add support details.");
    if (!doc.seo?.title?.trim() || !doc.seo?.description?.trim())
      checks.push("Review the search title and description.");
    return {
      ...saved(args.projectId, p),
      stage,
      destinations: {
        ...(apple && safe(storeLinks?.appStore)
          ? { appStore: storeLinks.appStore }
          : {}),
        ...(google && safe(storeLinks?.googlePlay)
          ? { googlePlay: storeLinks.googlePlay }
          : {}),
        ...(stage === "beta" && safe(doc.launch?.betaUrl)
          ? { beta: doc.launch.betaUrl }
          : {}),
      },
      requestedSlug: address,
      availability,
      replace,
      checks,
    };
  };
  server.registerTool(
    "get_website",
    {
      title: "Inspect Website",
      description:
        "Read the draft and revision, inspect available assets or studio options (section for field schema or handhelds), check a slug and replacement before publication, or read 30-day analytics and project-wide signup totals. Draft, analytics and preflight require a website variant.",
      inputSchema: z.strictObject({
        ...project,
        variantId: z.uuid().optional(),
        view: z
          .enum([
            "draft",
            "options",
            "assets",
            "preflight",
            "analytics",
            "waitlist_count",
          ])
          .default("draft"),
        section: section.optional(),
        slug: slug.optional(),
      }),
    },
    async ({ projectId, variantId, view, section, slug }) => {
      try {
        if ((section && view !== "options") || (slug && view !== "preflight"))
          invalid("Use section with options and slug with preflight.");
        const generationId = projectId;
        if (view === "options")
          return ok(
            await get("options", { generationId, section }),
            "Website Studio options",
          );
        if (view === "waitlist_count")
          return ok(
            await get("waitlist-count", { generationId }),
            "Project waitlist across all variants",
          );
        if (view === "assets") {
          const { context } = await client.getWebsite(projectId, variantId);
          return ok(
            {
              appName: context.appName,
              logoPath: context.logoPath,
              platform: context.platform,
              storeLinks: context.storeLinks,
              screenshots: context.screenshots.map(
                ({
                  path,
                  device,
                  source,
                }: {
                  path: string;
                  device: string;
                  source?: string;
                }) => ({ path, device, ...(source ? { source } : {}) }),
              ),
            },
            "Website assets by project-relative path",
          );
        }
        if (!variantId) invalid("Choose a website variantId.");
        const args = { projectId, variantId };
        if (view === "analytics")
          return ok(
            await get("audience", target(args)),
            "Website activity over the last 30 days. Store clicks are not confirmed installs.",
          );
        if (view === "preflight")
          return ok(
            await preflight(args, slug),
            "Check the address, warnings and any live site to replace. Use its website ID for replaceId only with approval.",
          );
        const {
          project: p,
          liveUrl,
          context,
          role,
          studioVersion,
          visibilityChecks,
        } = await current(args);
        return ok(
          {
            ...saved(projectId, p),
            liveUrl,
            studioVersion,
            visibilityChecks,
            document: p.document,
            storeLinks: context?.storeLinks,
            role,
          },
          "Website draft. Draft edits require publication to appear live.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.registerTool(
    "generate_website",
    {
      title: "Generate Website Draft",
      description:
        "Create a new unpublished variant using app metadata, an optional creative brief, ordered phone uploads and optional rendered gallery images. Uses generation resources. Does not replace a variant.",
      inputSchema: z.strictObject({
        ...project,
        creativeBrief: creativeBriefSchema.optional(),
        screenshotPaths: z
          .array(z.string().startsWith("mobile/"))
          .min(1)
          .max(8)
          .optional(),
        galleryScreenshotPaths: z.array(z.string()).min(1).max(12).optional(),
        screenshotVariantId: z.uuid().optional(),
      }),
    },
    async ({ projectId, ...args }) => {
      try {
        if (args.screenshotVariantId && !args.galleryScreenshotPaths)
          invalid(
            "Include rendered galleryScreenshotPaths for the chosen screenshot set.",
          );
        const { project: p } = await post<Save>("generate", {
          generationId: projectId,
          ...args,
        });
        return ok(
          saved(projectId, p),
          "Draft created. Review the website, then select a template and launch stage.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.registerTool(
    "update_website",
    {
      title: "Edit Website Draft",
      description:
        "Merge only supplied fields into a reviewed draft. Nested objects merge, arrays replace in full and null resets optional fields. Use the studio options view for exact section schemas. Saving never publishes.",
      inputSchema: z.strictObject({ ...revision, patch: change }),
    },
    async (args) => {
      try {
        const { project: p } = await post<Save>("edit", {
          ...target(args),
          expectedUpdatedAt: args.expectedUpdatedAt,
          patch: args.patch,
        });
        return ok(saved(args.projectId, p), "Saved changes to the draft.");
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.registerTool(
    "translate_website",
    {
      title: "Translate Website Draft",
      description:
        "Translate from the saved source language and save successful locales at the reviewed revision. Existing target translations can be replaced. Reports partial failures and consumes translation allowance.",
      inputSchema: z.strictObject({
        ...revision,
        sourceLanguage: z.string().min(2).max(32),
        targetLanguages: z.array(z.string().min(2).max(32)).min(1).max(40),
      }),
    },
    async (args) => {
      try {
        const {
          project: { document },
        } = await current(args);
        if (
          document.sourceLanguage &&
          document.sourceLanguage !== args.sourceLanguage
        )
          invalid("Use the source language of this draft.");
        const { results } = await post<{
          results: Array<{
            language: string;
            success: boolean;
            copy?: unknown;
            sourceHash?: string;
            error?: string;
          }>;
        }>("translate", {
          ...target(args),
          document,
          sourceLanguage: args.sourceLanguage,
          targetLanguages: args.targetLanguages,
        });
        const translations = { ...document.translations };
        const completed: string[] = [];
        for (const row of results)
          if (row.success && row.copy && row.sourceHash) {
            translations[row.language] = {
              copy: row.copy,
              sourceHash: row.sourceHash,
            };
            completed.push(row.language);
          }
        const failed = results
          .filter((r) => !completed.includes(r.language))
          .map(({ language, error }) => ({ language, error }));
        if (!completed.length)
          return ok(
            { completed, failed, saved: false },
            "No translations saved.",
          );
        const { project: p } = await client.updateWebsite({
          ...target(args),
          expectedUpdatedAt: args.expectedUpdatedAt,
          document: {
            ...document,
            sourceLanguage: args.sourceLanguage,
            translations,
          },
        });
        return ok(
          { ...saved(args.projectId, p), completed, failed, saved: true },
          "Saved translated locales in the draft.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.registerTool(
    "manage_website_preview",
    {
      title: "Manage Private Website Preview",
      description:
        "Issue or revoke the owner’s private preview link. Issuing replaces the previous link. Anyone with the URL can view this revision for up to 30 minutes.",
      inputSchema: z.strictObject({
        ...site,
        action: z.enum(["issue", "revoke"]),
        confirm,
      }),
    },
    async (args) => {
      try {
        const data = await post<{ token?: string; revoked?: boolean }>(
          "preview",
          { ...target(args), revoke: args.action === "revoke" },
        );
        if (args.action === "revoke") return ok({ revoked: data.revoked });
        const token = z.uuid().parse(data.token);
        return ok(
          {
            previewUrl: new URL(
              "/website-preview#" + token,
              client.credentials.baseUrl,
            ).href,
            maxMinutes: 30,
          },
          "Private preview. Editing the draft invalidates the link.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.registerTool(
    "publish_website",
    {
      title: "Publish or Unpublish Website",
      description:
        "Change a public website after reviewing its revision, slug and any replacement. Publishing requires slug. If another variant is live, supply the exact approved replacement website ID. Unpublishing takes this site offline.",
      inputSchema: z.strictObject({
        ...revision,
        action: z.enum(["publish", "unpublish"]),
        slug: slug.optional(),
        replaceId: z.uuid().optional(),
        confirm,
      }),
    },
    async (args) => {
      try {
        const isPublished = args.action === "publish";
        if (isPublished) {
          if (!args.slug) invalid("Specify the approved slug.");
          const plan = await preflight(args, args.slug, args.expectedUpdatedAt);
          if (!plan.availability?.available)
            invalid(plan.availability?.reason ?? "The address is unavailable.");
          if (plan.replace.length > 1 || plan.replace[0]?.id !== args.replaceId)
            invalid(
              "The live website differs from the approved replacement. Review preflight before publishing.",
            );
        } else if (args.slug || args.replaceId)
          invalid("Unpublishing does not accept a slug or replacement.");
        const { project: p, liveUrl } = await post<
          Save & { liveUrl?: string | null }
        >("publish", {
          ...target(args),
          expectedUpdatedAt: args.expectedUpdatedAt,
          slug: args.slug,
          replaceId: args.replaceId,
          isPublished,
        });
        return ok(
          { ...saved(args.projectId, p), liveUrl },
          "Website publication state updated.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.registerTool(
    "manage_website_domain",
    {
      title: "Manage Website Domain and Search Verification",
      description:
        "Check DNS instructions or connect/disconnect an approved domain. Inspect search verification before setting or clearing a Google HTML token for the exact live origin. DNS changes at the registrar remain external.",
      inputSchema: z.strictObject({
        ...site,
        action: z.enum([
          "status",
          "connect",
          "disconnect",
          "search_status",
          "set_verification",
          "clear_verification",
        ]),
        domain: z.string().trim().min(1).max(253).optional(),
        includeForwarding: z.boolean().optional(),
        origin: z.string().url().max(300).optional(),
        token: z.string().trim().min(1).max(512).optional(),
        confirm: confirm.optional(),
      }),
    },
    async (args) => {
      try {
        const { action, domain, origin, token, includeForwarding } = args;
        const scope = target(args);
        if (
          (domain !== undefined) !==
            ["connect", "disconnect"].includes(action) ||
          (includeForwarding !== undefined && action !== "connect") ||
          (origin !== undefined) !==
            ["set_verification", "clear_verification"].includes(action) ||
          (token !== undefined) !== (action === "set_verification")
        )
          invalid(
            "Provide domain for connect or disconnect, origin for verification changes and token only when setting verification.",
          );
        if (action === "status")
          return ok(
            await get("domain", scope),
            "Domain status and DNS instructions",
          );
        if (action === "search_status") {
          const info = await get<{
            origin: string | null;
            token: string | null;
          }>("search-verification", scope);
          return ok({
            origin: info.origin,
            hasVerificationToken: !!info.token,
          });
        }
        if (!args.confirm)
          invalid("Confirm the exact domain or verification change.");
        if (action === "connect")
          return ok(
            await post("domain", {
              ...scope,
              domain,
              includeForwarding: includeForwarding ?? false,
            }),
            "Check the returned DNS requirements before claiming the domain is active.",
          );
        if (action === "disconnect") {
          const { project: p } = await current(args);
          if (!p.custom_domain || p.custom_domain !== domain?.toLowerCase())
            invalid(
              "The connected domain does not match the requested removal.",
            );
          await post(
            "domain",
            { ...scope, expectedDomain: p.custom_domain },
            "DELETE",
          );
          return ok({ disconnected: domain });
        }
        await post("search-verification", {
          ...scope,
          origin,
          token: token ?? null,
        });
        return ok(
          { origin, hasVerificationToken: !!token },
          "Search verification metadata updated. Google verifies ownership separately.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.registerTool(
    "manage_website_campaigns",
    {
      title: "Website Smart Links",
      description:
        "List branded campaign URLs and redirect counts for a published site, or create or remove a campaign by slug. Tracking requires Unlimited. Removing a campaign deletes its counts. Redirects are not installs.",
      inputSchema: z.strictObject({
        ...site,
        action: z.enum(["list", "create", "remove"]),
        slug: z
          .string()
          .max(48)
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
          .optional(),
        confirm: confirm.optional(),
      }),
    },
    async (args) => {
      try {
        const { action, slug } = args;
        if (action === "list" ? slug !== undefined : !slug || !args.confirm)
          invalid(
            "List without a slug. Confirm creation or removal of the exact campaign slug.",
          );
        const data = await post<{
          origin: string;
          paid: boolean;
          apple: string;
          google: string;
          campaigns: {
            slug: string;
            apple: number;
            google: number;
            website: number;
          }[];
        }>("campaigns", { ...target(args), action, slug });
        const campaigns = data.campaigns.map(
          ({ slug, apple, google, website }) => ({
            slug,
            url: new URL(
              "/download?campaign=" + encodeURIComponent(slug),
              data.origin,
            ).href,
            redirects: { appStore: apple, googlePlay: google, website },
          }),
        );
        return ok(
          {
            origin: data.origin,
            trackingAvailable: data.paid,
            destinations: {
              ios: data.apple || data.origin,
              android: data.google || data.origin,
              desktop: data.origin,
            },
            campaigns,
          },
          data.paid
            ? "Campaign totals count redirects. A missing store destination falls back to the website."
            : "Campaign tracking requires Unlimited.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.registerTool(
    "manage_website_visibility",
    {
      title: "Website Search Visibility",
      description:
        "Check sitemap URLs, indexing, search queries and clicks from a linked Search Console account. Sync resubmits the sitemap and checks pages. Suggest generates draft SEO ideas without saving. Disconnect removes the connection. Connect Google in Website Studio.",
      inputSchema: z.strictObject({
        ...site,
        action: z.enum(["status", "sync", "suggest", "disconnect"]),
        confirm: confirm.optional(),
      }),
    },
    async (args) => {
      try {
        if (args.action !== "status" && !args.confirm)
          invalid(
            "Confirm the Search Console action or AI suggestion before continuing.",
          );
        const data = await post<{
          origin: string;
          urls: string[];
          tagSaved: boolean;
          configured: boolean;
          connected: boolean;
          report: unknown;
          issue: string | null;
          suggestion?: { title: string; description: string; reason: string };
          disconnected?: boolean;
        }>("visibility", { ...target(args), action: args.action });
        if (args.action === "suggest")
          return ok(
            { suggestion: data.suggestion },
            "Review the suggested title and description before saving. No draft fields changed.",
          );
        if (args.action === "disconnect")
          return ok({ disconnected: data.disconnected });
        const { origin, urls, tagSaved, configured, connected, report, issue } =
          data;
        return ok(
          {
            origin,
            urls,
            tagSaved,
            configured,
            connected,
            report,
            issue,
            editorUrl: editor(args.projectId, args.variantId),
          },
          connected
            ? "A submitted sitemap does not guarantee indexing. Use the report date and page statuses."
            : configured
              ? "Connect Google in Website Studio to inspect indexing."
              : "Google sign-in is unavailable. Manual search verification is available.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.registerTool(
    "list_website_signups",
    {
      title: "List Website Waitlist Entries",
      description:
        "Owner-only paginated email addresses and signup dates across a project's variants. Use only when individual entries are requested. Aggregate counts are available separately.",
      inputSchema: z.strictObject({
        ...project,
        q: z.string().trim().min(1).max(254).optional(),
        limit: z.number().int().min(1).max(50).default(20),
        offset: z.number().int().min(0).max(9999999).default(0),
      }),
    },
    async ({ projectId, q, limit, offset }) => {
      try {
        const { total, signups } = await get<{
          total: number;
          signups: { email: string; created_at: string }[];
        }>("waitlist", { generationId: projectId, q, limit, offset });
        const end = offset + signups.length;
        return ok(
          {
            total,
            signups: signups.map(({ email, created_at }) => ({
              email,
              createdAt: created_at,
            })),
            nextOffset: end < total && end > offset ? end : undefined,
          },
          "Private project waitlist, newest first",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.registerTool(
    "remove_website_signup",
    {
      title: "Remove Website Waitlist Entry",
      description:
        "Remove one approved email address from the project-wide waitlist across all website variants.",
      inputSchema: z.strictObject({
        ...project,
        email: z.string().trim().min(1).max(254),
        confirm,
      }),
    },
    async ({ projectId, email }) => {
      try {
        await post("waitlist", { generationId: projectId, email }, "DELETE");
        return ok(
          { success: true },
          "The requested address is no longer on this project's waitlist.",
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
}
