import assert from "node:assert/strict";
import test from "node:test";
import {
  findDisallowedComments,
  lintRepositoryComments,
} from "./lint-comments.mjs";

test("rejects narration, JSDoc, section dividers, TODOs, and cheat EXTERNAL tags", () => {
  const badCases = [
    ["a.ts", "// helper function\nexport const x = 1;\n"],
    ["a.ts", "/* block note */\nexport const x = 1;\n"],
    ["a.ts", "/** Returns one. */\nexport const x = () => 1;\n"],
    ["a.tsx", "export const C = () => <div>{/* title */}</div>;\n"],
    ["a.ts", "// EXTERNAL(todo): clean this up later when possible\nexport const x = 1;\n"],
    ["a.ts", "// EXTERNAL(hack): quick workaround for our bug\nexport const x = 1;\n"],
    ["a.ts", "// EXTERNAL(zod): short\nexport const x = 1;\n"],
    ["a.py", "# calculate total\nx = 1\n"],
    ["a.py", "# EXTERNAL(internal): our own module invariant here\nx = 1\n"],
  ];

  for (const [file, source] of badCases) {
    const violations = findDisallowedComments(source, file);
    assert.equal(
      violations.length,
      1,
      `Expected 1 violation for ${file}: ${source}`,
    );
  }
});

test("allows license headers, lint/type directives, shebangs, and valid EXTERNAL comments", () => {
  const goodCases = [
    ["a.ts", "// SPDX-License-Identifier: MIT\nexport const x = 1;\n"],
    ["a.ts", "/* Copyright 2026 AppLaunchFlow */\nexport const x = 1;\n"],
    ["a.ts", "// @ts-expect-error upstream typing mismatch\nexport const x = 1;\n"],
    ["a.ts", "// eslint-disable-next-line no-console\nconsole.log(1);\n"],
    ["a.ts", "/// <reference types=\"node\" />\nexport const x = 1;\n"],
    [
      "a.ts",
      "// EXTERNAL(cursor): Cursor drops tool _meta and requires mirrored payloads.\nexport const x = 1;\n",
    ],
    [
      "a.ts",
      "// EXTERNAL(openai-chatgpt): First line explains the upstream sandbox quirk\n// and the continuation line stays attached at the same column.\nexport const x = 1;\n",
    ],
    [
      "a.ts",
      'export const url = "https://example.com/a/*b*/";\nexport const rx = /https?:\\/\\/foo/;\n',
    ],
    [
      "a.py",
      "#!/usr/bin/env python3\n# noqa: E501\n# EXTERNAL(aws-lambda): Lambda freezes background threads between invocations.\nx = 1\n",
    ],
  ];

  for (const [file, source] of goodCases) {
    const violations = findDisallowedComments(source, file);
    assert.equal(
      violations.length,
      0,
      `Expected 0 violations for ${file}, got ${JSON.stringify(violations)}`,
    );
  }
});

test("repository has zero disallowed comments", () => {
  const { violations } = lintRepositoryComments();
  assert.deepEqual(violations, []);
});
