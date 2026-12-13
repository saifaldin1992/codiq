/**
 * Ideas study ك-6 — a product's formatted description WITHOUT HTML. The merchant writes a small
 * line markup — `## ` a heading, `- ` (or `• `) a bullet, `1. ` a numbered item, `**…**` bold —
 * and the page renders it as React elements, so nothing the merchant types is ever parsed as
 * markup by the browser: there is no HTML to sanitise. A description written before this is
 * plain text and reads exactly as it did (its line breaks kept).
 *
 * Pure (no React), so it is tested directly.
 */
export type Inline = { text: string; bold: boolean };
type Block =
  | { kind: "heading"; parts: Inline[] }
  | { kind: "bullets" | "numbers"; items: Inline[][] }
  | { kind: "paragraph"; lines: Inline[][] };

/** `**bold**` spans; an unclosed `**` is kept as typed. */
export function parseInline(line: string): Inline[] {
  const pieces = line.split("**");
  if (pieces.length % 2 === 0) return [{ text: line, bold: false }];
  return pieces
    .map((text, index) => ({ text, bold: index % 2 === 1 }))
    .filter((part) => part.text !== "");
}

const HEADING = /^##\s+(.+)$/;
const BULLET = /^[-•]\s+(.+)$/;
const NUMBER = /^\d{1,3}[.)]\s+(.+)$/;

export function parseDescription(text: string): Block[] {
  const blocks: Block[] = [];
  const last = () => blocks[blocks.length - 1];
  let breakBefore = true;
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    const heading = HEADING.exec(line);
    const listItem = BULLET.exec(line) ?? NUMBER.exec(line);
    const listKind = BULLET.test(line) ? "bullets" : "numbers";
    if (!line) breakBefore = true;
    else if (heading) blocks.push({ kind: "heading", parts: parseInline(heading[1]) });
    else if (listItem) {
      const open = last();
      if (open && open.kind === listKind && !breakBefore) open.items.push(parseInline(listItem[1]));
      else blocks.push({ kind: listKind, items: [parseInline(listItem[1])] });
    } else {
      const open = last();
      if (open && open.kind === "paragraph" && !breakBefore) open.lines.push(parseInline(line));
      else blocks.push({ kind: "paragraph", lines: [parseInline(line)] });
    }
    if (line) breakBefore = Boolean(heading);
  }
  return blocks;
}

export type MarkupKind = "heading" | "bullet" | "bold";

/**
 * The editor's toolbar: `heading`/`bullet` prefix every selected line (or the cursor's line);
 * `bold` wraps the selection (or inserts `****` with the cursor between). Returns the new text
 * and where the selection goes.
 */
export function applyMarkup(text: string, start: number, end: number, kind: MarkupKind) {
  if (kind === "bold") {
    const chosen = text.slice(start, end);
    const next = `${text.slice(0, start)}**${chosen}**${text.slice(end)}`;
    return { text: next, start: start + 2, end: end + 2 };
  }
  const prefix = kind === "heading" ? "## " : "- ";
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  const lineEndAt = text.indexOf("\n", end);
  const lineEnd = lineEndAt === -1 ? text.length : lineEndAt;
  const lines = text.slice(lineStart, lineEnd).split("\n");
  const marked = lines.map((line) => (line.startsWith(prefix) ? line : `${prefix}${line}`));
  const added = marked.join("\n").length - (lineEnd - lineStart);
  const next = `${text.slice(0, lineStart)}${marked.join("\n")}${text.slice(lineEnd)}`;
  return { text: next, start: start + prefix.length, end: end + added };
}
