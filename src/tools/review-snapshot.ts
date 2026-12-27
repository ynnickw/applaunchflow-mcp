import { randomUUID } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { invalid } from "../telemetry.js";
import { fail, ok } from "./utils.js";

export const browserPreviewOption = z
  .boolean()
  .optional()
  .describe(
    "For agents with a browser but no widget support. Returns a private one-use dashboard URL valid for five minutes. Do not combine with review:true.",
  );

export const browserPreviewInstructions =
  'Open previewUrl privately once in a browser with WebGL. Never share this bearer link or submit it to an external service. Wait for main[data-preview-state="ready"] and inspect each image, scrolling horizontally if needed. Report approximate fonts or errors. Request a fresh link if needed, never repeat an edit.';

export function browserPreviewLink(
  client: AppLaunchFlowClient,
  input: unknown,
  kind: "screenshots" | "graphics" = "graphics",
) {
  const parsed = z
    .object({
      token: z.string().regex(/^[\w-]{43}$/),
      expiresAt: z.string().datetime(),
    })
    .safeParse(input);
  if (!parsed.success || Date.parse(parsed.data.expiresAt) <= Date.now())
    throw new Error(
      "Browser preview unavailable. Request a fresh link from a compatible dashboard.",
    );
  const url = new URL(
    kind === "screenshots" ? "/mcp-assets/screenshot-preview.html" : "/mcp-assets/layout-result.html",
    client.credentials.baseUrl,
  );
  url.hash = "preview=" + parsed.data.token;
  return { previewUrl: url.href, expiresAt: parsed.data.expiresAt };
}

export const layoutReviewOption = z
  .boolean()
  .optional()
  .describe(
    "Set true for visual inspection in a widget host with app tool calls. The client shares one temporary PNG for this request. Pass the returned review object to view_review_snapshot.",
  );

export function layoutReview(projectId: string) {
  const snapshotId = randomUUID();
  return {
    widget: { snapshotId, expiresAt: Date.now() + 120_000 },
    review: { projectId, snapshotId, waitForPreview: true },
  };
}

export const layoutReviewInstructions =
  "Call view_review_snapshot with the returned review object to inspect this exact client preview. If no PNG arrives, report that visual inspection is unconfirmed. Never repeat a save to retry a preview.";

export async function readReviewSnapshot(
  client: AppLaunchFlowClient,
  target: {
    projectId: string;
    snapshotId: string;
    waitForVideo?: boolean;
    waitForPreview?: boolean;
  },
) {
  const data = await client.requestJson<{ png: string; mimeType: string }>(
    "/api/mcp/review-snapshot",
    { method: "POST", body: { action: "read", ...target } },
  );
  if (
    data.mimeType !== "image/png" ||
    !data.png ||
    data.png.length > 4_000_000 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(data.png)
  )
    invalid("Invalid snapshot.");
  return data.png;
}

export function registerReviewSnapshotTools(
  server: McpServer,
  client: AppLaunchFlowClient,
) {
  server.registerTool(
    "store_review_snapshot",
    {
      title: "Send Rendered Preview for Review",
      description:
        "App-only: temporarily stores a PNG rendered by the edit-result or promo video widget for visual review. Does not render on the server or modify a design or library asset.",
      inputSchema: z
        .object({
          projectId: z.string().uuid(),
          png: z.string().max(4_000_000),
          videoSnapshotId: z.string().uuid().optional(),
          previewSnapshotId: z.string().uuid().optional(),
        })
        .strict(),
      _meta: {
        ui: { visibility: ["app"] },
        "openai/widgetAccessible": true,
        "openai/visibility": "private",
      },
    },
    async ({ projectId, png, videoSnapshotId, previewSnapshotId }) => {
      if (videoSnapshotId && previewSnapshotId)
        return fail(new Error("Choose one review target."));
      try {
        const data = await client.requestJson<{ snapshotId: string }>(
          "/api/mcp/review-snapshot",
          {
            method: "POST",
            body: {
              action: "store",
              projectId,
              png,
              videoSnapshotId,
              previewSnapshotId,
            },
          },
        );
        return ok(
          { projectId, snapshotId: z.string().uuid().parse(data.snapshotId) },
          "Rendered preview ready for image review",
        );
      } catch {
        return fail(new Error("Preview context unavailable."));
      }
    },
  );
  server.registerTool(
    "view_review_snapshot",
    {
      title: "View Rendered Preview",
      description:
        "Returns the PNG from an edit or promo video widget. Supports waiting for an explicit review of screenshots, social graphics or video frames rendered in the client. Only the uploading user can retrieve it. The first successful read deletes the PNG immediately. Unread snapshots expire after fifteen minutes. Does not modify a design.",
      inputSchema: z
        .object({
          projectId: z.string().uuid(),
          snapshotId: z.string().uuid(),
          waitForVideo: z.boolean().optional(),
          waitForPreview: z.boolean().optional(),
        })
        .strict(),
    },
    async ({ projectId, snapshotId, waitForVideo, waitForPreview }) => {
      try {
        const data = await readReviewSnapshot(client, {
          projectId,
          snapshotId,
          waitForVideo,
          waitForPreview,
        });
        return {
          content: [
            { type: "image" as const, data, mimeType: "image/png" },
          ],
        };
      } catch {
        return fail(
          new Error(
            waitForPreview
              ? "No preview image received. The host must display the widget and allow app tool calls. Retry this same reference once if still loading. Do not claim inspection or repeat an edit."
              : waitForVideo
                ? "No video frames received. The widget requires project access and app tool calls. Retry the same review reference once if the widget is still loading. Do not claim visual inspection without the PNG."
                : "Snapshot unavailable, already retrieved or expired. Do not repeat an edit to inspect it.",
          ),
        );
      }
    },
  );
}
