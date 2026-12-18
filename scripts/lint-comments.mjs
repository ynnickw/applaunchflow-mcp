import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const IGNORED_DIRS = new Set([
  ".git",
  ".next",
  ".codex",
  ".worktrees",
  "worktrees",
  "node_modules",
  "build",
  "dist",
  "out",
  "coverage",
]);

const DISALLOWED_EXTERNAL_SOURCES = new Set([
  "todo",
  "fixme",
  "hack",
  "temp",
  "temporary",
  "note",
  "notes",
  "internal",
  "legacy",
  "workaround",
  "wip",
  "xxx",
  "misc",
  "other",
]);

const EXTERNAL_COMMENT_RE =
  /^EXTERNAL\(([a-z0-9][a-z0-9._/-]*)\):\s+(\S.{9,})$/is;

const LICENSE_RE =
  /(?:SPDX-License-Identifier:|Copyright\s*(?:\(c\)|©|\d{4})|\bLicensed under\b|\bMIT License\b|\bApache License\b)/i;

const JS_DIRECTIVE_RE =
  /^(?:eslint(?:-disable(?:-next-line|-line)?|-enable|-env)?\b|@ts-(?:expect-error|ignore|nocheck|check)\b|\/\s*<reference\b|@jsx(?:ImportSource|Frag|Runtime)?\b|prettier-ignore(?:-start|-end)?\b|biome-ignore\b|oxlint-disable(?:-next-line|-line)?\b|(?:istanbul|c8|v8)\s+ignore\b|webpack(?:ChunkName|Ignore|Mode|Preload|Prefetch)\s*:|@vite-ignore\b|[#@]__(?:PURE|NO_SIDE_EFFECTS)__\b|[@#]\s*sourceMappingURL=)/;

const ESLINT_GLOBALS_BLOCK_RE =
  /^globals?\s+[A-Za-z_$][\w$]*(?::(?:readonly|writable|off|true|false))?(?:\s*,\s*[A-Za-z_$][\w$]*(?::(?:readonly|writable|off|true|false))?)*$/;

const PY_DIRECTIVE_RE =
  /^(?:noqa(?:\s*:|\b)|type:\s*ignore\b|pyright:|pylint:|mypy:|ruff:|pragma:\s*no\s+cover\b|fmt:\s*(?:off|on|skip)\b|isort:|-\*-\s*coding:|coding[:=]\s*[-\w.]+)/i;

function normalizeCommentBody(rawText, language) {
  if (language === "python") {
    return rawText.replace(/^#/, "").trim();
  }
  if (rawText.startsWith("//")) {
    return rawText.slice(2).trim();
  }
  if (rawText.startsWith("/*")) {
    const inner = rawText.slice(2, rawText.endsWith("*/") ? -2 : undefined);
    return inner
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*\*\s?/, "").trim())
      .filter(Boolean)
      .join(" ")
      .trim();
  }
  return rawText.trim();
}

export function isValidExternalTag(body) {
  const match = EXTERNAL_COMMENT_RE.exec(body);
  if (!match) return false;
  return !DISALLOWED_EXTERNAL_SOURCES.has(match[1].toLowerCase());
}

export function scanJsTsComments(source, filePath = "file.tsx") {
  const isTsx = filePath.endsWith(".tsx") || filePath.endsWith(".jsx");
  const sf = ts.createSourceFile(
    filePath,
    source,
    ts.ScriptTarget.Latest,
    true,
    isTsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

  const byStart = new Map();

  function addRanges(ranges) {
    if (!ranges) return;
    for (const r of ranges) {
      if (byStart.has(r.pos)) continue;
      const startLC = sf.getLineAndCharacterOfPosition(r.pos);
      const endLC = sf.getLineAndCharacterOfPosition(
        Math.max(r.pos, r.end - 1),
      );
      byStart.set(r.pos, {
        pos: r.pos,
        end: r.end,
        kind:
          r.kind === ts.SyntaxKind.MultiLineCommentTrivia ? "block" : "line",
        text: source.slice(r.pos, r.end),
        startLine: startLC.line + 1,
        startCol: startLC.character + 1,
        endLine: endLC.line + 1,
        endCol: endLC.character + 1,
      });
    }
  }

  function visit(node) {
    if (
      node.kind === ts.SyntaxKind.JsxExpression &&
      node.expression === undefined
    ) {
      const innerStart = node.getStart(sf) + 1;
      const innerEnd = node.getEnd() - 1;
      const innerRanges = [
        ...(ts.getLeadingCommentRanges(source, innerStart) ?? []),
        ...(ts.getTrailingCommentRanges(source, innerStart) ?? []),
      ].filter((r) => r.pos >= innerStart && r.end <= innerEnd);
      addRanges(innerRanges);
    }
    addRanges(ts.getLeadingCommentRanges(source, node.getFullStart()));
    addRanges(ts.getTrailingCommentRanges(source, node.getEnd()));
    node.forEachChild(visit);
  }

  visit(sf);
  if (sf.endOfFileToken) {
    addRanges(
      ts.getLeadingCommentRanges(source, sf.endOfFileToken.getFullStart()),
    );
    addRanges(
      ts.getTrailingCommentRanges(source, sf.endOfFileToken.getFullStart()),
    );
  }

  const excludedSpans = [];
  function collectExcluded(node) {
    if (
      node.kind === ts.SyntaxKind.StringLiteral ||
      node.kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral ||
      node.kind === ts.SyntaxKind.TemplateHead ||
      node.kind === ts.SyntaxKind.TemplateMiddle ||
      node.kind === ts.SyntaxKind.TemplateTail ||
      node.kind === ts.SyntaxKind.RegularExpressionLiteral ||
      node.kind === ts.SyntaxKind.JsxText
    ) {
      excludedSpans.push([node.getStart(sf), node.getEnd()]);
    }
    node.forEachChild(collectExcluded);
  }
  collectExcluded(sf);
  excludedSpans.sort((a, b) => a[0] - b[0]);

  function isExcluded(pos) {
    let lo = 0;
    let hi = excludedSpans.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const [s, e] = excludedSpans[mid];
      if (pos < s) hi = mid - 1;
      else if (pos >= e) lo = mid + 1;
      else return true;
    }
    return false;
  }

  let i = 0;
  while (i < source.length - 1) {
    if (isExcluded(i)) {
      i++;
      continue;
    }
    const c0 = source.charCodeAt(i);
    const c1 = source.charCodeAt(i + 1);
    if (c0 === 47 && c1 === 47) {
      let end = i + 2;
      while (
        end < source.length &&
        source.charCodeAt(end) !== 10 &&
        source.charCodeAt(end) !== 13
      ) {
        end++;
      }
      addRanges([
        {
          pos: i,
          end,
          kind: ts.SyntaxKind.SingleLineCommentTrivia,
          hasTrailingNewLine: false,
        },
      ]);
      i = end;
      continue;
    }
    if (c0 === 47 && c1 === 42) {
      let end = source.indexOf("*/", i + 2);
      end = end === -1 ? source.length : end + 2;
      addRanges([
        {
          pos: i,
          end,
          kind: ts.SyntaxKind.MultiLineCommentTrivia,
          hasTrailingNewLine: false,
        },
      ]);
      i = end;
      continue;
    }
    i++;
  }

  return Array.from(byStart.values()).sort((a, b) => a.pos - b.pos);
}

const PY_SCAN_SCRIPT = `
import io, json, sys, tokenize
src = sys.stdin.read()
out = []
for tok in tokenize.generate_tokens(io.StringIO(src).readline):
    if tok.type == tokenize.COMMENT:
        out.append({
            "kind": "line",
            "text": tok.string,
            "startLine": tok.start[0],
            "startCol": tok.start[1] + 1,
            "endLine": tok.end[0],
            "endCol": tok.end[1] + 1,
        })
print(json.dumps(out))
`;

export function scanPythonComments(source) {
  const output = execFileSync("python3", ["-c", PY_SCAN_SCRIPT], {
    input: source,
    encoding: "utf8",
  });
  return JSON.parse(output);
}

export function findDisallowedComments(source, filePath) {
  const language = filePath.endsWith(".py") ? "python" : "js";
  const comments =
    language === "python"
      ? scanPythonComments(source)
      : scanJsTsComments(source, filePath);

  const violations = [];
  let activeExternal = null;
  let activeLicense = false;
  let prevLine = 0;

  for (const comment of comments) {
    if (comment.startLine === 1 && comment.text.startsWith("#!")) {
      prevLine = comment.endLine;
      continue;
    }

    const body = normalizeCommentBody(comment.text, language);
    const isTopHeader = comment.startLine <= 30;
    const isContinuationOfExternal =
      activeExternal !== null &&
      comment.kind === "line" &&
      comment.startLine === activeExternal.endLine + 1 &&
      comment.startCol === activeExternal.startCol;

    if (isContinuationOfExternal) {
      activeExternal = comment;
      prevLine = comment.endLine;
      continue;
    }
    activeExternal = null;

    if (isTopHeader && (LICENSE_RE.test(body) || (activeLicense && comment.startLine === prevLine + 1))) {
      activeLicense = true;
      prevLine = comment.endLine;
      continue;
    }
    activeLicense = false;

    const isDirective =
      language === "python"
        ? PY_DIRECTIVE_RE.test(body)
        : JS_DIRECTIVE_RE.test(body) ||
          (comment.kind === "block" && ESLINT_GLOBALS_BLOCK_RE.test(body));
    if (isDirective) {
      prevLine = comment.endLine;
      continue;
    }

    if (isValidExternalTag(body)) {
      if (comment.kind === "line") {
        activeExternal = comment;
      }
      prevLine = comment.endLine;
      continue;
    }

    violations.push({
      filePath,
      line: comment.startLine,
      column: comment.startCol,
      text: comment.text,
      message:
        "Disallowed code comment. Delete it, encode the rule in code/types/lint, or tag an upstream constraint with EXTERNAL(<source>): <reason>.",
    });
    prevLine = comment.endLine;
  }

  return violations;
}

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (/\.(?:ts|tsx|js|jsx|mjs|cjs|py)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

export function lintRepositoryComments(root = process.cwd()) {
  const files = walkFiles(root).sort();
  const violations = [];
  for (const full of files) {
    const rel = path.relative(root, full).split(path.sep).join("/");
    const source = fs.readFileSync(full, "utf8");
    for (const v of findDisallowedComments(source, rel)) {
      violations.push(v);
    }
  }
  return { filesScanned: files.length, violations };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { filesScanned, violations } = lintRepositoryComments();
  if (violations.length > 0) {
    console.error(
      `Comment lint failed with ${violations.length} violation(s) across ${filesScanned} file(s):`,
    );
    for (const v of violations.slice(0, 50)) {
      console.error(`  ${v.filePath}:${v.line}:${v.column} ${v.message}`);
      console.error(`    ${v.text.split(/\r?\n/)[0].slice(0, 120)}`);
    }
    if (violations.length > 50) {
      console.error(`  ... and ${violations.length - 50} more`);
    }
    process.exit(1);
  }
  console.log(`Comment lint OK: ${filesScanned} files scanned, 0 disallowed comments.`);
}
