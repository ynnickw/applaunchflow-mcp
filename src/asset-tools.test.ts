import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { connectTestClient } from "./test-client.js";
import { ASSET_LIST_URI } from "./tools/assets.js";
import { toolErrorCategory } from "./telemetry.js";

const projectId = "00000000-0000-4000-8000-000000000001";
const origin = "https://dashboard.applaunchflow.com";
test("folder uploads validate scope first and report uploaded paths when assignment fails without leaking credentials", async (t) => {
  const events: string[] = [];
  const folderId = "00000000-0000-4000-8000-000000000002";
  let scope = "tablet",
    moveFails = false;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/v1/assets/folders?"))
        return Response.json({
          organization: {
            folders: [{ id: folderId, device_type: scope, platform: "ios" }],
          },
        });
      if (url.endsWith("/signed-url")) {
        events.push("grant");
        const body = JSON.parse(String(init?.body));
        assert.match(body.filename, /.+-shot.png$/);
        return Response.json({
          uploadUrl: "https://upload.test/file?token=secret",
          path: "mobile/ios/new.png",
          filename: body.filename,
          subfolder: "mobile/ios",
        });
      }
      if (url.startsWith("https://upload.test/")) {
        events.push("upload");
        return new Response("");
      }
      assert.ok(url.endsWith("/api/v1/assets/folders"));
      events.push("move");
      assert.deepEqual(JSON.parse(String(init?.body)), {
        projectId,
        action: "move",
        folderId,
        paths: ["mobile/ios/new.png"],
      });
      return moveFails
        ? Response.json(
            { error: "https://private.test?token=secret" },
            { status: 500 },
          )
        : Response.json({ success: true });
    },
  );
  const { client, close } = await connect();
  const args = {
    projectId,
    folderId,
    deviceType: "mobile",
    platform: "ios",
    sources: [{ filename: "shot.png", base64: "YWJj" }],
  };
  try {
    assert.equal(
      (await client.callTool({ name: "upload_screenshots", arguments: args }))
        .isError,
      true,
    );
    assert.deepEqual(events, []);
    scope = "mobile";
    const success = await client.callTool({
      name: "upload_screenshots",
      arguments: args,
    });
    assert.notEqual(success.isError, true);
    assert.match(
      JSON.stringify(success.structuredContent),
      /"folderAssigned":true/,
    );
    assert.deepEqual(events, ["grant", "upload", "move"]);
    moveFails = true;
    const partial = await client.callTool({
      name: "upload_screenshots",
      arguments: args,
    });
    assert.equal(partial.isError, true);
    assert.equal(
      (partial.structuredContent as { success: boolean }).success,
      false,
    );
    assert.equal(toolErrorCategory(partial), "upstream_error");
    assert.match(
      JSON.stringify(partial.structuredContent),
      /mobile\/ios\/new.png/,
    );
    assert.match(
      JSON.stringify(partial.structuredContent),
      /"folderAssigned":false/,
    );
    assert.doesNotMatch(JSON.stringify(partial), /secret|uploadUrl/);
  } finally {
    await close();
  }
});
const connect = (token = "user-a", hosted = false) =>
  connectTestClient({ baseUrl: origin, token }, { hosted });

test("hosted upload schemas omit local paths while local schemas retain them", async () => {
  for (const hosted of [false, true]) {
    const { client, close } = await connect("user-a", hosted);
    try {
      const tools = (await client.listTools()).tools;
      const screenshots = tools.find(
        (tool) => tool.name === "upload_screenshots",
      )!;
      const asset = tools.find((tool) => tool.name === "upload_asset")!;
      const screenshotSource = (
        screenshots.inputSchema as unknown as {
          properties: {
            sources: { items: { properties: Record<string, unknown> } };
          };
        }
      ).properties.sources.items.properties;
      const assetSource = (
        asset.inputSchema as unknown as {
          properties: { source: { properties: Record<string, unknown> } };
        }
      ).properties.source.properties;

      assert.equal("path" in screenshotSource, !hosted);
      assert.equal("path" in assetSource, !hosted);
      assert.equal("url" in screenshotSource, true);
      assert.equal("base64" in screenshotSource, true);
    } finally {
      await close();
    }
  }
});

test("browse_assets isolates account data, strips private preview URLs from model output and exposes read-only UI", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(
        String(input),
        `${origin}/api/v1/assets/list?projectId=${projectId}`,
      );
      const token = new Headers(init?.headers).get("authorization");
      return Response.json({
        projectId,
        truncated: false,
        assets: [
          {
            path: "illustrations/sticker.svg",
            name: "sticker.svg",
            kind: "illustrations",
            mediaType: "image",
            previewUrl: `https://ubvbpgodmmitzutgshzu.supabase.co/file?token=${token?.endsWith("a") ? "private-a" : "private-b"}`,
          },
        ],
      });
    },
  );
  for (const token of ["user-a", "user-b"]) {
    const { client, close } = await connect(token);
    try {
      const tool = (await client.listTools()).tools.find(
        (tool) => tool.name === "browse_assets",
      )!;
      assert.equal(tool.annotations?.readOnlyHint, true);
      assert.equal(tool._meta?.["openai/outputTemplate"], ASSET_LIST_URI);
      const result = await client.callTool({
        name: "browse_assets",
        arguments: { projectId },
      });
      assert.notEqual(result.isError, true);
      const refresh = await client.callTool({name:"list_assets", arguments:{projectId}});
      assert.deepEqual(refresh.structuredContent, result.structuredContent);
      assert.deepEqual(refresh._meta?.assetList, result._meta?.assetList);
      assert.doesNotMatch(
        JSON.stringify({
          content: result.content,
          structuredContent: result.structuredContent,
        }),
        /private-|previewUrl/,
      );
      assert.match(
        JSON.stringify(result._meta),
        token === "user-a" ? /private-a/ : /private-b/,
      );
      assert.doesNotMatch(
        JSON.stringify(await client.readResource({ uri: ASSET_LIST_URI })),
        /private-a|private-b/,
      );
    } finally {
      await close();
    }
  }
});

test("upload_asset supports image/media/font categories and rejects wrong media before creating a signed upload", async (t) => {
  const requests: Array<{ url: string; body?: Record<string, string> }> = [];
  const fontRegistrations: Array<Record<string, string>> = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url === `${origin}/api/v1/assets/upload/signed-url`) {
        const body = JSON.parse(String(init?.body));
        requests.push({ url, body });
        return Response.json({
          uploadUrl: "https://upload.test/signed",
          path: `${body.fileType}/file`,
          filename: body.filename,
          subfolder: body.fileType,
          fullPath: `${projectId}/${body.fileType}/file`,
        });
      }
      if (url === `${origin}/api/v1/fonts`) {
        const body = JSON.parse(String(init?.body));
        fontRegistrations.push(body);
        return Response.json({ family: "Brand", font: { name: "Brand", path: body.path } });
      }
      assert.equal(url, "https://upload.test/signed");
      assert.equal(init?.method, "PUT");
      requests.push({ url });
      return new Response(null, { status: 200 });
    },
  );
  const { client, close } = await connect();
  try {
    for (const [fileType, filename, contentType] of [
      ["illustration", "sticker.svg", "image/svg+xml"],
      ["logo", "logo.png", "image/png"],
      ["background", "background.webp", "image/webp"],
      ["panorama", "panorama.jpg", "image/jpeg"],
      ["recording-library", "recording.mp4", "video/mp4"],
      ["mockup-media", "soundtrack.mp3", "audio/mpeg"],
      ["promo-media", "music.mp3", "audio/mpeg"],
      ["font", "brand.woff2", "font/woff2"],
    ]) {
      const result = await client.callTool({
        name: "upload_asset",
        arguments: {
          projectId,
          fileType,
          source: {
            filename,
            base64: Buffer.from("fixture-bytes").toString("base64"),
          },
        },
      });
      assert.notEqual(result.isError, true, JSON.stringify(result));
      assert.equal(requests.at(-2)?.body?.contentType, contentType);
      assert.equal(requests.at(-2)?.body?.fileType, fileType === "mockup-media" ? "recording-library" : fileType);
    }
    assert.deepEqual(fontRegistrations, [{ projectId, path: "font/file" }]);
    const before = requests.length;
    const rejected = await client.callTool({
      name: "upload_asset",
      arguments: {
        projectId,
        fileType: "illustration",
        source: { filename: "video.mp4", base64: "YWJj" },
      },
    });
    assert.equal(rejected.isError, true);
    assert.equal(toolErrorCategory(rejected), "validation");
    assert.equal(requests.length, before);
    const screenshot = await client.callTool({
      name: "upload_screenshots",
      arguments: {
        projectId,
        deviceType: "tablet",
        platform: "android",
        sources: [{ filename: "shot.png", base64: "YWJj" }],
      },
    });
    assert.notEqual(screenshot.isError, true);
    assert.equal(requests.at(-2)?.body?.platform, "android");
    assert.equal(requests.at(-2)?.body?.deviceType, "tablet");
  } finally {
    await close();
  }
});

test("folder sources that cannot upload as asked are rejected before any write", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected request");
  });
  const folder = await mkdtemp(join(tmpdir(), "applaunchflow-assets-"));
  const { client, close } = await connect();
  const uploadScreenshots = (args: Record<string, unknown>) =>
    client.callTool({
      name: "upload_screenshots",
      arguments: { projectId, deviceType: "mobile", platform: "ios", ...args },
    });
  const uploadAsset = () =>
    client.callTool({
      name: "upload_asset",
      arguments: { projectId, fileType: "illustration", source: { path: folder } },
    });
  try {
    await writeFile(join(folder, "photo.heic"), "x");
    for (const result of [
      await uploadScreenshots({ sources: [{ path: folder }] }),
      await uploadAsset(),
    ]) {
      assert.equal(result.isError, true);
      assert.match(JSON.stringify(result.content), /contains no PNG/);
    }
    await writeFile(join(folder, "a.png"), "a");
    await writeFile(join(folder, "b.png"), "b");
    const collapsed = await uploadScreenshots({
      overwrite: true,
      sources: [{ path: folder, filename: "home.png" }],
    });
    assert.equal(collapsed.isError, true);
    assert.match(JSON.stringify(collapsed.content), /filename would overwrite/);
    const many = await uploadAsset();
    assert.equal(many.isError, true);
    assert.match(JSON.stringify(many.content), /contains 2 images/);
    assert.equal(fetchMock.mock.callCount(), 0);
  } finally {
    await close();
    await rm(folder, { recursive: true, force: true });
  }
});

test("list_assets follows storage offsets even when a page contains filtered entries", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = new URL(String(input));
    assert.equal(url.searchParams.get("projectId"), projectId);
    const offset = url.searchParams.get("offset");
    assert.ok(offset === null || offset === "100");
    return Response.json({
      projectId, truncated: offset === null,
      assets: offset === null ? [] : [{
        path: "illustrations/older.svg", name: "older.svg", kind: "illustrations", mediaType: "image",
      }],
    });
  });
  const { client, close } = await connect("token");
  try {
    const page = async (offset?: number) => {
      const result = await client.callTool({ name: "list_assets", arguments: { projectId, offset } });
      return (result.structuredContent as { data: { nextOffset: number | null; assets: {path: string}[] } }).data;
    };
    const first = await page();
    assert.equal(first.nextOffset, 100);
    const last = await page(first.nextOffset);
    assert.equal(last.assets[0].path, "illustrations/older.svg");
    assert.equal(last.nextOffset, null);
  } finally {
    await close();
  }
});

test("list_assets does not display forbidden or wrong-project results", async (t) => {
  let response = Response.json({ error: "Forbidden" }, { status: 403 });
  t.mock.method(globalThis, "fetch", async () => response.clone());
  const { client, close } = await connect();
  try {
    assert.equal(
      (await client.callTool({ name: "list_assets", arguments: { projectId } }))
        .isError,
      true,
    );
    response = Response.json({
      projectId: "00000000-0000-4000-8000-000000000002",
      assets: [],
      truncated: false,
    });
    assert.equal(
      (await client.callTool({ name: "list_assets", arguments: { projectId } }))
        .isError,
      true,
    );
  } finally {
    await close();
  }
});

test("iframe upload grants are app-only, account-authenticated and private; uploads only create unique objects", async (t) => {
  const bodies: Record<string, string>[] = [];
  const tokens: string[] = [];
  let reject = false;
  let wrongProject = false;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(String(input), `${origin}/api/v1/assets/upload/signed-url`);
      assert.equal(init?.method, "POST");
      tokens.push(new Headers(init?.headers).get("authorization")!);
      const body = JSON.parse(String(init?.body));
      bodies.push(body);
      if (reject) return Response.json({ error: "Forbidden" }, { status: 403 });
      const folders: Record<string, string> = {
        illustration: "illustrations",
        logo: "logo",
        background: "backgrounds",
        font: "fonts",
        "recording-library": "mockups",
        "promo-media": "promo-media",
      };
      const path = `${body.fileType ? folders[body.fileType] : `${body.deviceType}/${body.platform}`}/${body.filename}`;
      return Response.json({
        path,
        filename: body.filename,
        fullPath: `${projectId}/${path}`,
        subfolder: path.split("/")[0],
        uploadUrl: `https://ubvbpgodmmitzutgshzu.supabase.co/storage/v1/object/upload/sign/screenshots/${wrongProject ? "00000000-0000-4000-8000-000000000002" : projectId}/${path}?token=private-upload-token`,
      });
    },
  );
  const request = {
    projectId,
    kind: "illustrations",
    filename: "test.png",
    contentType: "image/png",
    sizeBytes: 100,
  };
  for (const token of ["user-a", "user-b"]) {
    const { client, close } = await connect(token);
    try {
      const tools = (await client.listTools()).tools;
      const tool = tools.find((tool) => tool.name === "prepare_asset_upload")!;
      assert.deepEqual(
        (tool._meta?.ui as { visibility: string[] }).visibility,
        ["app"],
      );
      assert.equal(tool._meta?.["openai/visibility"], "private");
      assert.equal(tool._meta?.["openai/widgetAccessible"], true);
      assert.equal(tool.annotations?.destructiveHint, false);
      assert.equal(
        tools.find((tool) => tool.name === "list_assets")?._meta?.[
          "openai/widgetAccessible"
        ],
        true,
      );
      const result = await client.callTool({
        name: "prepare_asset_upload",
        arguments: request,
      });
      assert.notEqual(result.isError, true);
      assert.doesNotMatch(
        JSON.stringify({
          content: result.content,
          structuredContent: result.structuredContent,
        }),
        /uploadUrl|private-upload-token|Bearer/,
      );
      assert.match(JSON.stringify(result._meta), /private-upload-token/);
      assert.equal(tokens.at(-1), `Bearer ${token}`);
      assert.equal(bodies.at(-1)?.fileType, "illustration");
      assert.equal(bodies.at(-1)?.upsert, undefined);
      assert.notEqual(bodies.at(-1)?.filename, request.filename);
      const before = bodies.length;
      for (const invalid of [
        { sizeBytes: 0 },
        { sizeBytes: 25 * 1024 * 1024 + 1 },
        { contentType: "text/html" },
        { filename: "../test.png" },
      ]) {
        const result = await client.callTool({
          name: "prepare_asset_upload",
          arguments: { ...request, ...invalid },
        });
        assert.equal(result.isError, true);
      }
      assert.equal(bodies.length, before);
      reject = true;
      const denied = await client.callTool({
        name: "prepare_asset_upload",
        arguments: request,
      });
      assert.equal(denied.isError, true);
      assert.equal(denied._meta, undefined);
      reject = false;
      wrongProject = true;
      const mismatch = await client.callTool({
        name: "prepare_asset_upload",
        arguments: request,
      });
      assert.equal(mismatch.isError, true);
      assert.doesNotMatch(JSON.stringify(mismatch), /private-upload-token/);
      wrongProject = false;
    } finally {
      await close();
    }
  }
  assert.notEqual(bodies[0].filename, bodies[1].filename);
});

test("upload failures preserve safe categories without exposing signed URLs or API bodies", async (t) => {
  let status = 403;
  let binary = false;
  t.mock.method(globalThis, "fetch", async (input: unknown) => {
    if (String(input).endsWith("/signed-url") && binary)
      return Response.json({
        uploadUrl: "https://upload.test/file?token=private-upload-token",
        path: "logo/new.png",
        filename: "new.png",
        subfolder: "logo",
      });
    return Response.json(
      { error: { message: "private-upload-token", code: "private-code" } },
      { status },
    );
  });
  const { client, close } = await connect();
  try {
    for (const phase of ["authorization", "binary"]) {
      binary = phase === "binary";
      for (const [httpStatus, category] of [
        [403, "forbidden"],
        [503, "upstream_error"],
      ] as const) {
        status = httpStatus;
        const result = await client.callTool({
          name: "upload_asset",
          arguments: {
            projectId,
            fileType: "logo",
            source: { filename: "logo.png", base64: "YWJj" },
          },
        });
        assert.equal(result.isError, true);
        assert.equal(toolErrorCategory(result), category, phase);
        assert.doesNotMatch(
          JSON.stringify(result),
          /private-|uploadUrl|Bearer/,
        );
      }
    }
  } finally {
    await close();
  }
});

test("direct transfers reject mixed modes, invalid captures and untrusted grants", async (t) => {
  let grants = 0;
  t.mock.method(globalThis, "fetch", async () => {
    grants++;
    return Response.json({
      path: "mobile/ios/one.png",
      fullPath: projectId + "/mobile/ios/one.png",
      uploadUrl: "https://invalid.test/file?token=private-upload-token",
    });
  });
  const { client, close } = await connect("user-a", true);
  const directFiles = [{ filename: "one.png", sizeBytes: 12 }];
  try {
    for (const input of [
      { overwrite: true },
      { targetPath: "old.png" },
      { folderId: projectId },
      { sources: [{ base64: "YWJj" }] },
      { directFiles: Array(11).fill(directFiles[0]) },
      { directFiles: [{ filename: "../a.png", sizeBytes: 1 }] },
      { directFiles: [{ filename: "a.png", sizeBytes: 26 * 1024 * 1024 }] },
      { directFiles: [] },
      {},
    ]) {
      const result = await client.callTool({
        name: "upload_screenshots",
        arguments: {
          projectId,
          deviceType: "mobile",
          platform: "ios",
          directFiles,
          ...input,
        },
      });
      assert.equal(result.isError, true);
      assert.doesNotMatch(JSON.stringify(result), /private-upload-token/);
    }
    assert.equal(grants, 1);
  } finally {
    await close();
  }
});
