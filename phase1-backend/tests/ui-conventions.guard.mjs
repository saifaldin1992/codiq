/**
 * Mechanical guards for interface decisions that are cheap to break by accident
 * and expensive to notice: a rule nobody checks is a promise, not a rule.
 *
 * Today it holds four:
 *
 * **ق-98 / P27-10** — no raw `type="password"` anywhere in `client/src`. Every
 * password field goes through `components/ui/password-input`, so the reveal
 * toggle the owner asked for is present on all of them by construction rather
 * than on the five somebody remembered. This is also ق-06: a visual component is
 * built once in the library and used, never re-hand-rolled beside one screen.
 *
 * The library component itself is the single legitimate place the attribute may
 * appear, and it is excluded by path.
 *
 * **Video tip #1** — content that is loading shows its shape (`<LoadingSkeleton>` from
 * `components/ui/skeleton`), not a spinner: the page does not jump when the data lands, and the
 * wait reads shorter. A spinner stays only inside an action — a button that is sending, a tile
 * that is uploading — and there it is small: `<LoaderCircle>` at h-4 / size-4 or smaller. A
 * bigger one, or one with no size at all (lucide draws 24px), is a content loader in disguise.
 *
 * **Video tip #15** — every `<img>` says when it loads. `loading="lazy"` is the default choice:
 * a list of forty product cards must not download forty pictures nobody has scrolled to. The
 * picture the page is about (the first banner, the product's main photo, the header logo, a
 * receipt about to print) says `eager`. The rule is that the choice is written, not left to the
 * browser's default, which is eager for everything.
 *
 * **ق-374** — the line that says how an action went is `<Notice>` (`components/ui/notice.tsx`).
 * Copied by hand it was silent to a screen reader in 96 of 105 refusals. A `<p>` on danger-soft
 * or success-soft in bold is that line; one with its own border is a banner, and stays its own.
 *
 * **ق-381** — a badge, an icon tile and an outlined field are `<Badge>`, `<IconTile>` and
 * `<TextField>` / `<SelectField>` / `<TextAreaField>`; since **ق-382** a card is `<Card>`, a button
 * `<Button>` and a choice in a row `<Chip>`. `helpers/hand-made-shapes.mjs` finds copies.
 *
 * **ق-492** — a day and a file are chosen in Arabic: `<DateField>` and `<FileField>` alone hold
 * the browser's own fields (`helpers/arabic-fields.mjs`).
 *
 * **ق-385** — a button does not choose its own corners (`helpers/own-corners.mjs`).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { foreignFields } from "./helpers/arabic-fields.mjs";
import { handMadeShapes } from "./helpers/hand-made-shapes.mjs";
import { ownCorners } from "./helpers/own-corners.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CLIENT = join(repoRoot, "client", "src");
const EXTENSIONS = [".ts", ".tsx"];

/** The one file allowed to name the attribute — it is what everything else uses. */
const OWNER_OF_THE_ATTRIBUTE = "client/src/components/ui/password-input.tsx";

function sourceFiles(directory) {
  const found = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) found.push(...sourceFiles(path));
    else if (EXTENSIONS.some((extension) => entry.endsWith(extension))) found.push(path);
  }
  return found;
}

export function findRawPasswordFields() {
  const violations = [];
  for (const file of sourceFiles(CLIENT)) {
    const relativePath = relative(repoRoot, file).replace(/\\/g, "/");
    if (relativePath === OWNER_OF_THE_ATTRIBUTE) continue;
    readFileSync(file, "utf8")
      .split(/\r?\n/)
      .forEach((line, index) => {
        if (/type\s*=\s*["']password["']/.test(line) || /type:\s*["']password["']/.test(line)) {
          violations.push({ file: relativePath, line: index + 1, text: line.trim().slice(0, 140) });
        }
      });
  }
  return violations;
}

const SMALL = /\b(?:h|size)-(?:2|2\.5|3|3\.5|4)\b/;

export function findContentSpinners() {
  const violations = [];
  for (const file of sourceFiles(CLIENT)) {
    const relativePath = relative(repoRoot, file).replace(/\\/g, "/");
    readFileSync(file, "utf8")
      .split(/\r?\n/)
      .forEach((line, index) => {
        const tag = /<LoaderCircle\b[^>]*>/.exec(line)?.[0];
        if (!tag || /className=\{/.test(tag) || SMALL.test(tag)) return;
        violations.push({ file: relativePath, line: index + 1, text: line.trim().slice(0, 140) });
      });
  }
  return violations;
}

export function findUndecidedImages() {
  const violations = [];
  for (const file of sourceFiles(CLIENT)) {
    const relativePath = relative(repoRoot, file).replace(/\\/g, "/");
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/<img\b[\s\S]*?\/>/g)) {
      if (/\bloading=/.test(match[0])) continue;
      const line = source.slice(0, match.index).split("\n").length;
      violations.push({ file: relativePath, line, text: match[0].split("\n")[0].trim() });
    }
  }
  return violations;
}

const OWNER_OF_THE_NOTICE = "client/src/components/ui/notice.tsx";

export function findHandWrittenNotices() {
  const violations = [];
  for (const file of sourceFiles(CLIENT)) {
    const relativePath = relative(repoRoot, file).replace(/\\/g, "/");
    if (relativePath === OWNER_OF_THE_NOTICE || !file.endsWith(".tsx")) continue;
    const text = readFileSync(file, "utf8");
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const visit = (node) => {
      if (ts.isJsxOpeningElement(node) && node.tagName.getText() === "p") {
        const look = /className=[\s\S]*/.exec(node.getText())?.[0] ?? "";
        if (
          /bg-codiq-(?:danger|success)-soft/.test(look) &&
          /font-semibold/.test(look) &&
          !/\bborder\b|\bborder-|rounded-full/.test(look)
        ) {
          const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
          violations.push({ file: relativePath, line, text: look.split("\n")[0].slice(0, 100) });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return violations;
}

/**
 * ق-377 — two more lines written by hand, both silent to a screen reader: the spinner beside
 * «loading…» (<LoadingLine>), and a bare red `<p>{failure}</p>` (<Notice tone="danger">).
 */
const LOADING_LINE = "client/src/components/ui/loading-line.tsx";
const REFUSALS = new Set(["failure", "error", "refused", "loadError"]);

export function findSilentLines() {
  const violations = [];
  for (const file of sourceFiles(CLIENT)) {
    const relativePath = relative(repoRoot, file).replace(/\\/g, "/");
    if (relativePath === LOADING_LINE || !file.endsWith(".tsx")) continue;
    const text = readFileSync(file, "utf8");
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const visit = (node) => {
      if (ts.isJsxElement(node) && /^(?:p|div)$/.test(node.openingElement.tagName.getText())) {
        const use = silentLine(node);
        const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        if (use) violations.push({ file: relativePath, line, text: `use ${use}` });
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return violations;
}

/** The component this element is a hand-written copy of, if it is one. */
function silentLine(node) {
  const [first, second, ...more] = node.children.filter(
    (child) => !/^(?:\{" "\})?$/.test(child.getText().trim())
  );
  if (!first || more.length) return null;
  const opening = node.openingElement.getText();
  const spinner = ts.isJsxSelfClosingElement(first) && first.tagName.getText() === "LoaderCircle";
  const words = second && (ts.isJsxText(second) || ts.isJsxExpression(second));
  if (spinner && words) return "<LoadingLine>";
  const bare = !second && ts.isJsxExpression(first) && !/\brole=/.test(opening);
  const named = bare ? (first.expression?.getText() ?? "").split(".").pop() : "";
  if (REFUSALS.has(named) && /text-codiq-danger/.test(opening))
    return '<Notice tone="danger">';
  return null;
}

/** ق-379 — looks that were pasted from file to file; each has one component now. */
const LOOKS = [
  {
    use: "<SectionLabel>",
    tag: "p",
    look: "flex items-center gap-2 text-xs font-bold tracking-wide text-codiq-accent",
  },
  {
    use: "<MarketButtonLink>",
    tag: "Link",
    look: "rounded-full bg-codiq-accent px-5 py-2.5 text-sm font-bold text-codiq-surface",
  },
];

export function findPastedLooks() {
  const violations = [];
  for (const file of sourceFiles(CLIENT)) {
    if (!file.endsWith(".tsx")) continue;
    const text = readFileSync(file, "utf8");
    for (const { use, tag, look } of LOOKS) {
      const pieces = text.split(`<${tag} `).slice(1);
      const pasted = pieces.filter((piece) => {
        const named = /^[^>]*?className="([^"]*)"/.exec(piece)?.[1].split(" ") ?? [];
        return look.split(" ").every((word) => named.includes(word));
      });
      if (pasted.length)
        violations.push({ file: relative(repoRoot, file), use, times: pasted.length });
    }
  }
  return violations;
}

const pasted = findPastedLooks();
if (pasted.length) {
  console.error(
    `ق-379: a look that has a component is pasted by hand:\n` +
      pasted.map((v) => `  ${v.file} ×${v.times} — use ${v.use}`).join("\n")
  );
  process.exitCode = 1;
}

const LIBRARY = "client/src/components/ui/";
const handMade = sourceFiles(CLIENT)
  .filter((file) => file.endsWith(".tsx") && !relative(repoRoot, file).startsWith(LIBRARY))
  .flatMap((file) =>
    handMadeShapes(file, CLIENT).map(({ line, use }) => `${relative(repoRoot, file)}:${line} — use ${use}`)
  );
if (handMade.length) {
  console.error(
    `ق-381: ${handMade.length} shape(s) written by hand that are components:\n  ` +
      handMade.join("\n  ")
  );
  process.exitCode = 1;
}

const corners = sourceFiles(CLIENT)
  .filter((file) => file.endsWith(".tsx"))
  .flatMap((file) =>
    ownCorners(file, CLIENT).map((v) => `${relative(repoRoot, file)}:${v.line} — ${v.corners}`)
  );
if (corners.length) {
  console.error(
    `ق-385: ${corners.length} button(s) with corners of their own. Drop the class: the shape is ` +
      `--codiq-button-radius, one value for all:\n  ${corners.join("\n  ")}`
  );
  process.exitCode = 1;
}

const FIELD_OWNERS = new Set(
  ["date-field", "file-field", "box", "number-field"].map((name) => `${LIBRARY}${name}.tsx`)
);
const foreign = sourceFiles(CLIENT)
  .filter((file) => file.endsWith(".tsx") && !FIELD_OWNERS.has(relative(repoRoot, file)))
  .flatMap((file) => {
    const text = readFileSync(file, "utf8");
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    return foreignFields(source).map((v) => `${relative(repoRoot, file)}:${v.line} — ${v.text}`);
  });
if (foreign.length) {
  console.error(
    `ق-492: ${foreign.length} field(s) a browser writes or refuses in its own way:\n  ` +
      foreign.join("\n  ")
  );
  process.exitCode = 1;
}

const silent = findSilentLines();
if (silent.length) {
  console.error(
    `ق-377: ${silent.length} line(s) a screen reader never hears:\n` +
      silent.map((v) => `  ${v.file}:${v.line} — ${v.text}`).join("\n")
  );
  process.exitCode = 1;
}

const notices = findHandWrittenNotices();
if (notices.length) {
  console.error(
    `ق-374: ${notices.length} outcome line(s) written by hand. Use <Notice tone="danger"> ` +
      `(or "success") so it is announced and looks the same everywhere:\n` +
      notices.map((v) => `  ${v.file}:${v.line} — ${v.text}`).join("\n")
  );
  process.exitCode = 1;
}

const undecided = findUndecidedImages();
if (undecided.length) {
  console.error(
    `Video tip #15: ${undecided.length} <img> without loading=. Say lazy (the default ` +
      `choice) or eager (the picture the page is about):\n` +
      undecided.map((v) => `  ${v.file}:${v.line} — ${v.text}`).join("\n")
  );
  process.exitCode = 1;
}

const spinners = findContentSpinners();
if (spinners.length) {
  console.error(
    `Video tip #1: ${spinners.length} content-sized spinner(s). Loading content shows ` +
      `<LoadingSkeleton>; a spinner belongs inside an action, at h-4 or smaller:\n` +
      spinners.map((v) => `  ${v.file}:${v.line} — ${v.text}`).join("\n")
  );
  process.exitCode = 1;
}

const violations = findRawPasswordFields();
if (violations.length) {
  console.error(
    `P27-10 (ق-98): ${violations.length} password field(s) bypass <PasswordInput>. ` +
      `Use it instead so the reveal toggle is there by construction:\n` +
      violations.map((v) => `  ${v.file}:${v.line} — ${v.text}`).join("\n")
  );
  process.exitCode = 1;
} else if (!process.exitCode) {
  console.log(
    JSON.stringify(
      {
        suite: "ui-conventions",
        status: "passed",
        summary: {
          rawPasswordFields: 0,
          contentSpinners: 0,
          undecidedImages: 0,
          handWrittenNotices: 0,
          silentLines: 0,
          pastedLooks: 0,
          handMadeShapes: 0,
          ownCorners: 0,
        },
      },
      null,
      2
    )
  );
}
