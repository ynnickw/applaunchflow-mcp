import { setTimeout as sleep } from "node:timers/promises";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { AppLaunchFlow, type FormatId } from "../client/official.js";
import type { AppLaunchFlowClient } from "../client/api.js";
import { upstreamSignal } from "../request-context.js";
import { ok, fail, startProgressHeartbeat } from "./utils.js";
export function registerReleaseTools(
  server: McpServer,
  base: AppLaunchFlowClient,
) {
  const client = () => new AppLaunchFlow(base.credentials);
  server.registerTool(
    "list_export_formats",
    {
      title: "List Export Formats",
      description:
        "Lists screenshot export formats, device families, platforms, authored dimensions and available resolution presets. Read-only.",
      inputSchema: z.object({}),
    },
    async () => {
      try {
        return ok(await client().formats(), "Supported export formats");
      } catch (e) {
        return fail(e);
      }
    },
  );
  server.registerTool(
    "render_screenshots",
    {
      title: "Render Screenshots",
      description:
        "Starts one screenshot export for the active or specified variant. Requires available API export allowance and prior validation of every language against the export format catalog for the target store. Saved translations can include unsupported store locales. Supports preset or custom dimensions, independent phone layouts and up to ten screens per validated iOS package. Identical retries after an uncertain outcome reuse the original idempotencyKey. Changing inputs after a definitive rejection requires a new key. Plan and quota rejections include a dashboard link for manual export.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        variantId: z.string().uuid().optional(),
        formats: z.array(z.string()),
        resolutions: z
          .record(
            z.string(),
            z.union([
              z.object({ preset: z.enum(["play-high", "preview"]) }).strict(),
              z
                .object({
                  width: z.number().int().min(320).max(8192),
                  height: z.number().int().min(320).max(8192),
                })
                .strict(),
            ]),
          )
          .optional(),
        languages: z.array(z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/, "Use the exact saved locale, e.g. en-US. The editor default language requires a localized translation before API export."))
          .describe("Saved locale codes verified against the target store in the export formats catalog. One unsupported locale rejects the entire batch, even for an existing translation."),
        idempotencyKey: z.string().min(8).max(128),
      }),
    },
    async ({ idempotencyKey, formats, ...input }) => {
      try {
        return ok(
          await client().createRender(
            { ...input, formats: formats as FormatId[], package: "fastlane" },
            idempotencyKey,
          ),
          "Render accepted; poll its status",
        );
      } catch (e) {
        return fail(e, {
          editor: "editor",
          projectId: input.projectId,
          variantId: input.variantId,
        });
      }
    },
  );
  server.registerTool(
    "list_release_renders",
    {
      title: "List Screenshot Export Jobs",
      description:
        "Recover a project's screenshot API exports, newest first. Returns job and variant IDs, statuses and nextCursor. Does not start or charge for an export. Excludes dashboard, graphics and video history.",
      inputSchema: z.object({
        projectId: z.string().uuid(),
        limit: z.number().int().min(1).max(100).optional(),
        cursor: z.string().min(1).optional(),
      }),
    },
    async (input) => {
      try {
        return ok(await client().listRenders(input), "Screenshot API export jobs");
      } catch (e) {
        return fail(e);
      }
    },
  );
  server.registerTool(
    "cancel_release_render",
    {
      title: "Cancel Queued Screenshot Export",
      description:
        "Cancel a specific queued screenshot API export before dispatch, only on explicit request. Dispatched jobs cannot be cancelled.",
      inputSchema: z.object({
        renderId: z.string().uuid(),
        confirm: z.literal(true).describe("The user requested cancellation of this exact job."),
        idempotencyKey: z.string().min(8).max(128).describe("Unique to this cancellation. Reuse on retries."),
      }),
    },
    async ({ renderId, idempotencyKey }) => {
      try {
        return ok(await client().cancelRender(renderId, idempotencyKey), "Screenshot export cancellation status");
      } catch (e) {
        return fail(e);
      }
    },
  );
  server.registerTool(
    "get_release_render",
    {
      title: "Get Release Render",
      description:
        "Returns the status, progress and available download artifacts of an existing screenshot render job. Pass waitSeconds (up to 45) to wait briefly for completion before returning. Read-only.",
      inputSchema: z.object({
        renderId: z.string().uuid(),
        waitSeconds: z
          .number()
          .int()
          .min(0)
          .max(45)
          .optional()
          .describe(
            "Optional short wait window (seconds, up to 45) to poll until completion instead of making repeated status calls.",
          ),
      }),
    },
    async ({ renderId, waitSeconds = 0 }, ctx) => {
      const stopHeartbeat =
        waitSeconds > 0
          ? startProgressHeartbeat(ctx, "Waiting for screenshot render…")
          : () => {};
      try {
        const api = client();
        let render = await api.getRender(renderId);
        const isPending = (status: string) =>
          status === "queued" ||
          status === "dispatching" ||
          status === "rendering";
        if (waitSeconds > 0 && isPending(render.status)) {
          const deadline = Date.now() + waitSeconds * 1000;
          const signal = upstreamSignal((waitSeconds + 5) * 1000);
          while (
            isPending(render.status) &&
            Date.now() < deadline &&
            !signal.aborted
          ) {
            const delayMs = Math.min(1500, Math.max(200, deadline - Date.now()));
            await sleep(delayMs, undefined, { signal }).catch(() => {});
            if (signal.aborted) break;
            render = await api.getRender(renderId);
          }
        }
        const artifacts =
          render.status === "succeeded"
            ? await Promise.all([
                api.getManifest(renderId),
                api.getDownload(renderId),
              ])
            : null;
        return ok(
          {
            ...render,
            ...(artifacts
              ? { manifest: artifacts[0], download: artifacts[1] }
              : {}),
          },
          "Release render status",
        );
      } catch (e) {
        return fail(e);
      } finally {
        stopHeartbeat();
      }
    },
  );
}
