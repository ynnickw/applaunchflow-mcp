import assert from "node:assert/strict";
import test from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAppLaunchFlowServer } from "./index.js";

test("review snapshots expose an app-only upload and return image content to the model", async (t) => {
  const projectId = "00000000-0000-4000-8000-000000000001";
  const snapshotId = "00000000-0000-4000-8000-000000000099";
  let denied = false;
  const requests: Record<string, unknown>[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(
        String(input),
        "https://dashboard.applaunchflow.com/api/v1/review-snapshots",
      );
      assert.equal(
        new Headers(init?.headers).get("Authorization"),
        "Bearer snapshot-user",
      );
      if (denied)
        return Response.json({ error: "private diagnostic" }, { status: 403 });
      const body = JSON.parse(String(init?.body));
      requests.push(body);
      assert.equal(body.projectId, projectId);
      if (body.action === "store") return Response.json({ snapshotId });
      assert.equal(body.snapshotId, snapshotId);
      return Response.json({ png: "iVBORw0KGgo=", mimeType: "image/png" });
    },
  );
  const server = createAppLaunchFlowServer(
    { baseUrl: "https://dashboard.applaunchflow.com", token: "snapshot-user" },
    { hosted: true },
  );
  const client = new Client({ name: "snapshot-test", version: "1" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  await client.connect(ct);
  try {
    const { tools } = await client.listTools();
    const upload = tools.find((tool) => tool.name === "store_review_snapshot")!;
    assert.deepEqual(
      (upload._meta?.ui as { visibility: string[] }).visibility,
      ["app"],
    );
    const reader = tools.find((tool) => tool.name === "view_review_snapshot")!;
    assert.equal(reader.annotations?.readOnlyHint, false);
    assert.equal(reader.annotations?.destructiveHint, true);
    assert.equal(reader.annotations?.idempotentHint, false);
    assert.equal(reader.annotations?.openWorldHint, false);
    assert.equal(reader.outputSchema, undefined);
    const stored = await client.callTool({
      name: "store_review_snapshot",
      arguments: { projectId, png: "iVBORw0KGgo=" },
    });
    assert.equal(stored.isError, undefined);
    assert.doesNotMatch(JSON.stringify(stored), /iVBORw0KGgo/);
    const read = await client.callTool({
      name: "view_review_snapshot",
      arguments: { projectId, snapshotId },
    });
    assert.deepEqual(read.content, [
      { type: "image", data: "iVBORw0KGgo=", mimeType: "image/png" },
    ]);
    assert.equal(
      read.structuredContent,
      undefined,
      "JSON must not shadow the image in structured-output clients",
    );
    const video = await client.callTool({
      name: "store_review_snapshot",
      arguments: {
        projectId,
        png: "iVBORw0KGgo=",
        videoSnapshotId: snapshotId,
      },
    });
    assert.equal(video.isError, undefined);
    assert.equal(requests.at(-1)?.videoSnapshotId, snapshotId);
    const videoRead = await client.callTool({
      name: "view_review_snapshot",
      arguments: { projectId, snapshotId, waitForVideo: true },
    });
    assert.equal(requests.at(-1)?.waitForVideo, true);
    assert.deepEqual(videoRead.content, read.content);
    const sheet = await client.callTool({
      name: "store_review_snapshot",
      arguments: { projectId, png: "iVBORw0KGgo=", previewSnapshotId: snapshotId },
    });
    assert.equal(sheet.isError, undefined);
    assert.equal(requests.at(-1)?.previewSnapshotId, snapshotId);
    const preview = await client.callTool({
      name: "view_review_snapshot",
      arguments: { projectId, snapshotId, waitForPreview: true },
    });
    assert.equal(requests.at(-1)?.waitForPreview, true);
    assert.deepEqual(preview.content, read.content);
    denied = true;
    const unavailable = await client.callTool({
      name: "view_review_snapshot",
      arguments: { projectId, snapshotId, waitForVideo: true },
    });
    assert.equal(unavailable.isError, true);
    assert.doesNotMatch(
      JSON.stringify(unavailable),
      /click|private diagnostic/i,
    );
    const failed = await client.callTool({
      name: "view_review_snapshot",
      arguments: { projectId, snapshotId },
    });
    assert.equal(failed.isError, true);
    assert.doesNotMatch(JSON.stringify(failed), /private diagnostic/);
  } finally {
    await client.close();
    await server.close();
  }
});
