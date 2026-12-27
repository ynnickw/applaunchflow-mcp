import assert from "node:assert/strict";
import test from "node:test";
import {
  MANIFEST_PATHS,
  isDeployablePath,
  validateReleaseState,
} from "./release-consistency.mjs";

const versionsAt = (version) =>
  Object.fromEntries(MANIFEST_PATHS.map((path) => [path, version]));

const alignedRelease = {
  versions: versionsAt("0.3.10"),
  previousVersion: "0.3.9",
};

test("classifies production inputs separately from workflow and documentation files", () => {
  assert.equal(isDeployablePath("src/http.ts"), true);
  assert.equal(
    isDeployablePath("picker-release/picker-release-test.json.gz"),
    true,
  );
  assert.equal(isDeployablePath("Dockerfile"), true);
  assert.equal(isDeployablePath("tsconfig.build.json"), true);
  assert.equal(isDeployablePath("server.json"), true);
  assert.equal(isDeployablePath(".claude-plugin/plugin.json"), true);
  assert.equal(isDeployablePath(".cursor-plugin/plugin.json"), true);
  assert.equal(isDeployablePath(".github/workflows/ci.yml"), false);
  assert.equal(isDeployablePath("README.md"), false);
});

test("accepts aligned releases with a version increase", () => {
  assert.deepEqual(
    validateReleaseState({
      ...alignedRelease,
      changedPaths: ["src/http.ts", "package.json", "server.json"],
    }),
    {
      deployableChanges: ["src/http.ts", "package.json", "server.json"],
      version: "0.3.10",
    },
  );
});

test("rejects a stale version in any released manifest", () => {
  for (const path of [
    "package-lock.json",
    "server.json",
    "plugin.json",
    "gemini-extension.json",
    ".claude-plugin/plugin.json",
    ".cursor-plugin/plugin.json",
    "plugins/antigravity/plugin.json",
  ]) {
    assert.ok(MANIFEST_PATHS.includes(path), path);
    assert.throws(
      () =>
        validateReleaseState({
          ...alignedRelease,
          versions: { ...alignedRelease.versions, [path]: "0.3.9" },
          changedPaths: [path],
        }),
      /Release versions must match/,
    );
  }
});

test("rejects deployable changes without a version increase", () => {
  assert.throws(
    () =>
      validateReleaseState({
        ...alignedRelease,
        versions: versionsAt("0.3.9"),
        changedPaths: ["src/http.ts"],
      }),
    /Deployable changes require a version increase/,
  );
});

test("allows workflow-only changes without a version increase", () => {
  const result = validateReleaseState({
    ...alignedRelease,
    versions: versionsAt("0.3.9"),
    changedPaths: [".github/workflows/ci.yml"],
  });
  assert.deepEqual(result.deployableChanges, []);
});
