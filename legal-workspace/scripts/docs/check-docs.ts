/**
 * Documentation check (docs/documentation-standard.md, "Automated checks").
 * Fails on relative links or images whose target does not exist, images
 * without alt text, non-descriptive link text, and user-guide links that
 * leave docs/user-guide/. Heading anchors and external URLs are not checked.
 *
 * Usage: tsx scripts/docs/check-docs.ts
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const repoRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  encoding: "utf8",
}).trim();

/** Preserved byte for byte as historical source; never edited. */
const EXCLUDED_FILES = new Set(["original-repository/README.md"]);

const USER_GUIDE_DIR = path.join(repoRoot, "legal-workspace/docs/user-guide");

/** Link text that does not say where the link goes (compared lowercased). */
const NON_DESCRIPTIVE_TEXT = new Set([
  "here",
  "click here",
  "this",
  "this link",
  "this page",
  "link",
  "more",
  "read more",
]);

const INLINE_LINK =
  /(!?)\[([^\]]*)\]\(\s*<?([^)\s>]*)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
const REFERENCE_LINK = /\[([^\]]+)\]\[[^\]]*\]/g;
const REFERENCE_DEFINITION = /^\s{0,3}\[[^\]]+\]:\s*<?([^\s>]+)>?/;
const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const INLINE_CODE = /(`+)[^`]*?\1/g;
const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

type Problem = { file: string; line: number; message: string };

function markdownFiles(): string[] {
  const listed = execFileSync(
    "git",
    [
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
      "--",
      "*.md",
    ],
    { cwd: repoRoot, encoding: "utf8" },
  );
  return [...new Set(listed.split("\0"))]
    .filter((file) => file !== "" && !EXCLUDED_FILES.has(file))
    .filter((file) => existsSync(path.join(repoRoot, file)))
    .sort();
}

function isInside(child: string, parent: string): boolean {
  const relative = path.relative(parent, child);
  return (
    relative === "" ||
    (!relative.startsWith("..") && !path.isAbsolute(relative))
  );
}

function normalizedText(text: string): string {
  return text
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[.:!]+$/, "")
    .trim()
    .toLowerCase();
}

/** Returns a problem message for one link target, or null if it is fine. */
function checkTarget(fileAbs: string, rawTarget: string): string | null {
  const inUserGuide = isInside(fileAbs, USER_GUIDE_DIR);
  if (rawTarget === "") return "link has an empty target";
  if (rawTarget.startsWith("#")) return null;
  if (URL_SCHEME.test(rawTarget) || rawTarget.startsWith("//")) {
    return inUserGuide
      ? `user-guide pages link only to other guide pages: ${rawTarget}`
      : null;
  }

  const pathPart = rawTarget.split("#")[0].split("?")[0];
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathPart);
  } catch {
    return `malformed link target: ${rawTarget}`;
  }
  const resolved = decoded.startsWith("/")
    ? path.join(repoRoot, decoded)
    : path.resolve(path.dirname(fileAbs), decoded);

  if (!isInside(resolved, repoRoot)) {
    return `link leaves the repository: ${rawTarget}`;
  }
  if (inUserGuide && !isInside(resolved, USER_GUIDE_DIR)) {
    return `user-guide pages link only to other guide pages: ${rawTarget}`;
  }
  if (!existsSync(resolved)) return `missing link target: ${rawTarget}`;
  return null;
}

function checkFile(file: string): { problems: Problem[]; links: number } {
  const fileAbs = path.join(repoRoot, file);
  const lines = readFileSync(fileAbs, "utf8").split(/\r?\n/);
  const problems: Problem[] = [];
  let links = 0;
  let fence: { char: string; length: number } | null = null;

  lines.forEach((rawLine, index) => {
    const report = (message: string) =>
      problems.push({ file, line: index + 1, message });

    const fenceMatch = FENCE.exec(rawLine);
    if (fence !== null) {
      const closes =
        fenceMatch !== null &&
        fenceMatch[1][0] === fence.char &&
        fenceMatch[1].length >= fence.length &&
        rawLine.trim() === fenceMatch[1];
      if (closes) fence = null;
      return;
    }
    if (fenceMatch !== null) {
      fence = { char: fenceMatch[1][0], length: fenceMatch[1].length };
      return;
    }

    const line = rawLine.replace(INLINE_CODE, "");

    for (const [, bang, text, target] of line.matchAll(INLINE_LINK)) {
      links += 1;
      const isImage = bang === "!";
      if (isImage && text.trim() === "") report("image has no alt text");
      if (!isImage) {
        const normalized = normalizedText(text);
        if (NON_DESCRIPTIVE_TEXT.has(normalized)) {
          report(`non-descriptive link text: "${text}"`);
        } else if (URL_SCHEME.test(normalized)) {
          report(`link text is a bare URL: "${text}"`);
        }
      }
      const targetProblem = checkTarget(fileAbs, target);
      if (targetProblem !== null) report(targetProblem);
    }

    for (const [, text] of line.matchAll(REFERENCE_LINK)) {
      if (NON_DESCRIPTIVE_TEXT.has(normalizedText(text))) {
        report(`non-descriptive link text: "${text}"`);
      }
    }

    const definition = REFERENCE_DEFINITION.exec(line);
    if (definition !== null) {
      links += 1;
      const targetProblem = checkTarget(fileAbs, definition[1]);
      if (targetProblem !== null) report(targetProblem);
    }
  });

  if (fence !== null) {
    problems.push({
      file,
      line: lines.length,
      message: "unclosed code fence",
    });
  }
  return { problems, links };
}

const files = markdownFiles();
let totalLinks = 0;
const problems: Problem[] = [];
for (const file of files) {
  const result = checkFile(file);
  totalLinks += result.links;
  problems.push(...result.problems);
}

for (const problem of problems) {
  console.error(`${problem.file}:${problem.line}: ${problem.message}`);
}
console.log(
  `docs:check: ${files.length} Markdown files, ${totalLinks} links checked, ${problems.length} problem(s)`,
);
if (problems.length > 0) process.exitCode = 1;
