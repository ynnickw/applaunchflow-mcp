import { z } from "zod";

const id = z.string().trim().min(1).max(128);
const version = z.string().regex(/^\d+(\.\d+){0,2}$/);
const track = z.string().regex(/^[\w.:-]{1,100}$/);
const code = z.string().regex(/^[1-9]\d{0,9}$/);
const fraction = z.number().gt(0).lt(1);
const traffic = z.number().int().min(1).max(100);
const file = {
  fileSize: z
    .number()
    .int()
    .positive()
    .max(256 * 1024 * 1024),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
};
const target = z.union([
  z.strictObject({ versionId: id }),
  z.strictObject({ track, versionCode: code }),
]);
export const releaseViews = ["versions", "builds", "experiments"] as const;
export const releaseChanges = [
  z.strictObject({
    action: z.literal("rename-page"),
    pageId: id,
    name: z.string().trim().min(1).max(50),
  }),
  z.strictObject({ action: z.literal("delete-page"), pageId: id }),
  z.strictObject({
    action: z.literal("set-deep-link"),
    pageId: id,
    versionId: id,
    deepLink: z.string().url().max(2048).nullable(),
  }),
  z.strictObject({
    action: z.literal("set-promotional-text"),
    pageId: id,
    versionId: id,
    localizationId: id,
    promotionalText: z.string().max(170),
  }),
  z.strictObject({
    action: z.literal("remove-locale"),
    pageId: id,
    versionId: id,
    localizationId: id,
  }),
  z.strictObject({
    action: z.literal("remove-test-locale"),
    experimentId: id,
    treatmentId: id,
    localizationId: id,
  }),
  z.strictObject({
    action: z.literal("upload-build"),
    artifact: z.union([
      z.strictObject({
        ...file,
        format: z.literal("ipa"),
        versionString: version,
        buildNumber: version,
      }),
      z.strictObject({
        ...file,
        format: z.literal("aab"),
        track,
        versionCode: code,
      }),
    ]),
  }),
  z.strictObject({
    action: z.literal("create-version"),
    versionString: version,
    track: track.optional(),
    versionCode: code.optional(),
  }),
  z.strictObject({
    action: z.literal("attach-build"),
    versionId: id,
    buildId: id,
  }),
  z.strictObject({
    action: z.literal("set-release-mode"),
    versionId: id,
    mode: z.enum(["MANUAL", "AFTER_APPROVAL", "SCHEDULED"]),
    earliestReleaseDate: z.string().datetime().optional(),
  }),
  z.strictObject({
    action: z.literal("submit-version"),
    target,
    fraction: z
      .number()
      .gt(0)
      .lte(1)
      .optional()
      .describe(
        "Required for Play submissions. Use 1 for full rollout. Omit for Apple.",
      ),
  }),
  z.strictObject({ action: z.literal("release-version"), versionId: id }),
  z.strictObject({
    action: z.literal("set-rollout"),
    target,
    state: z.enum(["enable", "pause", "resume", "complete", "increase"]),
    fraction: fraction.optional(),
  }),
  z.strictObject({ action: z.literal("start-test"), experimentId: id }),
  z.strictObject({ action: z.literal("stop-test"), experimentId: id }),
  z.strictObject({
    action: z.literal("update-test"),
    experimentId: id,
    name: z.string().trim().min(1).max(64),
    trafficPercent: traffic,
  }),
  z.strictObject({
    action: z.literal("add-treatment"),
    experimentId: id,
    name: id,
  }),
  z.strictObject({
    action: z.literal("update-treatment"),
    experimentId: id,
    treatmentId: id,
    name: id,
    appIconName: id.optional(),
  }),
  z.strictObject({
    action: z.literal("delete-treatment"),
    experimentId: id,
    treatmentId: id,
  }),
  z.strictObject({ action: z.literal("delete-test"), experimentId: id }),
] as const;
export const releaseSchema = z.discriminatedUnion("action", releaseChanges);
export type ReleaseChange = z.infer<typeof releaseSchema>;
export type Artifact = Extract<
  ReleaseChange,
  { action: "upload-build" }
>["artifact"];
const common = [
  "link-app",
  "publish",
  "reply",
  "upload-build",
  "create-version",
  "submit-version",
  "set-rollout",
];
export const storeActions = {
  apple: [
    ...common,
    "attach-build",
    "set-release-mode",
    "release-version",
    "create-page",
    "rename-page",
    "delete-page",
    "set-deep-link",
    "set-promotional-text",
    "remove-locale",
    "remove-test-locale",
    "create-draft",
    "add-locale",
    "submit-page",
    "set-visible",
    "create-test",
    "add-test-locale",
    "submit-test",
    "start-test",
    "stop-test",
    "update-test",
    "add-treatment",
    "update-treatment",
    "delete-treatment",
    "delete-test",
    "place",
    "remove-placement",
    "submit-assets",
    "archive-asset",
    "delete-asset",
  ],
  google_play: [...common, "add-locales"],
};
