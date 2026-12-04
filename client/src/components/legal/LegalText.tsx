/**
 * Renders a legal page's plain text: «## » heads a section, «- » is a bullet, a line wrapped
 * in ** is bold, a blank line ends a paragraph. Nothing is parsed as HTML — the owner types
 * text, and text is all that reaches the page.
 */
import type { ReactNode } from "react";

type Block = { kind: "h" | "p" | "ul"; lines: string[] };

function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const last = blocks.at(-1);
    if (!line) blocks.push({ kind: "p", lines: [] });
    // Each line is trimmed first, so «## » typed alone arrives as «##»: an empty head, not text.
    else if (/^##(\s|$)/.test(line)) {
      // ...still a break: the text either side of it is not one paragraph.
      blocks.push(
        line.slice(2).trim()
          ? { kind: "h", lines: [line.slice(2).trim()] }
          : { kind: "p", lines: [] }
      );
    } else if (/^-(\s|$)/.test(line)) {
      const item = line.slice(1).trim();
      if (!item) blocks.push({ kind: "p", lines: [] });
      else if (last?.kind === "ul") last.lines.push(item);
      else blocks.push({ kind: "ul", lines: [item] });
    } else if (last?.kind === "p") last.lines.push(line);
    else blocks.push({ kind: "p", lines: [line] });
  }
  return blocks.filter((block) => block.lines.length);
}

function inline(text: string): ReactNode {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return parts.map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part));
}

export function LegalText({ text }: { text: string }) {
  return (
    <div className="space-y-4 text-[15px] leading-8 text-[var(--codiq-text)]">
      {blocksOf(text).map((block, index) =>
        block.kind === "h" ? (
          <h2 key={index} className="pt-3 text-lg font-bold text-[var(--codiq-text)]">
            {inline(block.lines[0])}
          </h2>
        ) : block.kind === "ul" ? (
          <ul key={index} className="list-disc space-y-1.5 pr-6">
            {block.lines.map((line, i) => (
              <li key={i}>{inline(line)}</li>
            ))}
          </ul>
        ) : (
          <p key={index}>{inline(block.lines.join(" "))}</p>
        )
      )}
    </div>
  );
}
