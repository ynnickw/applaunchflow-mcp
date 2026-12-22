import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppLaunchFlowClient } from "../client/api.js";
import { fail, ok } from "./utils.js";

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
        const data = await client.requestJson<{
          png: string;
          mimeType: string;
        }>("/api/mcp/review-snapshot", {
          method: "POST",
          body: {
            action: "read",
            projectId,
            snapshotId,
            waitForVideo,
            waitForPreview,
          },
        });
        if (
          data.mimeType !== "image/png" ||
          !data.png ||
          data.png.length > 4_000_000 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(data.png)
        )
          throw new Error("Invalid snapshot");
        return {
          content: [
            { type: "image" as const, data: data.png, mimeType: "image/png" },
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
