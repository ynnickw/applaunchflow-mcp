import { z } from "zod";

export const projectPath = z
  .string()
  .min(1)
  .max(512)
  .refine(
    (path) =>
      !/[\\\0]/.test(path) &&
      path
        .split("/")
        .every((segment) => segment && segment !== "." && segment !== ".."),
    "Use a project-relative storage path.",
  );
