/**
 * Ideas study ك-6 — a product's description drawn from its line markup (lib/rich-description):
 * headings, bullet and numbered lists, bold. Every piece is a React text node — nothing the
 * merchant typed is ever read as HTML. Colours come from the caller, so the storefront and the
 * market each keep their own.
 */
import { Fragment } from "react";
import { parseDescription, type Inline } from "@/lib/rich-description";

function Line({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((part, index) =>
        part.bold ? (
          <strong key={index} className="font-bold">
            {part.text}
          </strong>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        )
      )}
    </>
  );
}

export function RichDescription({ text, className }: { text: string; className?: string }) {
  return (
    <div data-testid="rich-description" className={`space-y-3 ${className ?? ""}`}>
      {parseDescription(text).map((block, index) => {
        if (block.kind === "heading")
          return (
            <h3 key={index} className="pt-1 text-base font-black">
              <Line parts={block.parts} />
            </h3>
          );
        if (block.kind === "paragraph")
          return (
            <p key={index}>
              {block.lines.map((line, at) => (
                <Fragment key={at}>
                  {at ? <br /> : null}
                  <Line parts={line} />
                </Fragment>
              ))}
            </p>
          );
        const List = block.kind === "bullets" ? "ul" : "ol";
        return (
          <List
            key={index}
            className={`space-y-1 pr-5 ${block.kind === "bullets" ? "list-disc" : "list-decimal"}`}
          >
            {block.items.map((item, at) => (
              <li key={at}>
                <Line parts={item} />
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}
