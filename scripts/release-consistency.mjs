import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isVersionIncrease } from "./release-version.mjs";

const DEPLOYABLE_PATHS = [
  /^\.claude-plugin\/plugin\.json$/,
  /^\.cursor-plugin\/plugin\.json$/,
  /^src\//,
  /^picker-release\//,
  /^Dockerfile$/,
  /^package(?:-lock)?\.json$/,
  /^railway\.json$/,
  /^server\.json$/,
  /^tsconfig(?:\.build)?\.json$/,
];

export function isDeployablePath(path) {
  return DEPLOYABLE_PATHS.some((pattern) => pattern.test(path));
}

export const MANIFEST_PATHS = [
  "package.json",
  "package-lock.json",
  "server.json",
  "plugin.json",
  "gemini-extension.json",
  ".claude-plugin/plugin.json",
  ".cursor-plugin/plugin.json",
  "plugins/antigravity/plugin.json",
];

export function validateReleaseState({
  versions,
  previousVersion,
  changedPaths,
}) {
  if (new Set(Object.values(versions)).size !== 1) {
    throw new Error(
      `Release versions must match: ${Object.entries(versions)
        .map(([path, version]) => `${path}=${version}`)
        .join(", ")}`,
    );
  }
  const packageVersion = versions["package.json"];

  const deployableChanges = changedPaths.filter(isDeployablePath);
  if (
    deployableChanges.length > 0 &&
    !isVersionIncrease(previousVersion, packageVersion)
  ) {
    throw new Error(
      `Deployable changes require a version increase from ${previousVersion}; current version is ${packageVersion}. Changed: ${deployableChanges.join(", ")}`,
    );
  }

  return { deployableChanges, version: packageVersion };
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const baseIndex = process.argv.indexOf("--base");
  const headIndex = process.argv.indexOf("--head");
  const base = baseIndex >= 0 ? process.argv[baseIndex + 1] : undefined;
  const head = headIndex >= 0 ? process.argv[headIndex + 1] : "HEAD";
  if (!base || !head || /^0+$/.test(base)) {
    console.error(
      "Usage: node scripts/release-consistency.mjs --base <git-sha> [--head <git-sha>]",
    );
    process.exit(2);
  }

  const previousPackage = JSON.parse(git("show", `${base}:package.json`));
  const changedPaths = git("diff", "--name-only", base, head)
    .split("\n")
    .filter(Boolean);

  try {
    const result = validateReleaseState({
      versions: {
        ...Object.fromEntries(
          MANIFEST_PATHS.map((path) => [path, readJson(path).version]),
        ),
        "package-lock.json root":
          readJson("package-lock.json").packages?.[""]?.version,
      },
      previousVersion: previousPackage.version,
      changedPaths,
    });
    console.log(
      `Release consistency passed for ${result.version}; ${result.deployableChanges.length} deployable file(s) changed.`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
