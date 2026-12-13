/**
 * Ideas study ك-6 — the product's «الوصف» with a three-button toolbar (heading, list, bold) that
 * writes the line markup into the text, and a preview drawn exactly as the shopper will see it.
 * The text stays plain (up to 4,000 characters, as before); the toolbar only saves typing.
 */
import { useRef } from "react";
import { Bold, Heading, List } from "lucide-react";
import { t } from "@/i18n";
import { RichDescription } from "@/components/rich/description";
import { applyMarkup, type MarkupKind } from "@/lib/rich-description";

const TOOLS = [
  ["heading", Heading, "description.heading"],
  ["bullet", List, "description.bullet"],
  ["bold", Bold, "description.bold"],
] as const;

export function DescriptionField(props: {
  value: string;
  onChange: (value: string) => void;
  rows: number;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const mark = (kind: MarkupKind) => {
    const field = area.current;
    if (!field) return;
    const next = applyMarkup(props.value, field.selectionStart, field.selectionEnd, kind);
    props.onChange(next.text);
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(next.start, next.end);
    });
  };
  const marked = /^(##\s|[-•]\s|\d{1,3}[.)]\s)|\*\*/m.test(props.value);
  return (
    <div className="block text-right">
      <span className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-codiq-text-secondary">
          {t("description.label")}
        </span>
        <span className="flex gap-1">
          {TOOLS.map(([kind, Icon, label]) => (
            <button
              key={kind}
              type="button"
              aria-label={t(label)}
              title={t(label)}
              data-testid={`description-${kind}`}
              onClick={() => mark(kind)}
              className="grid h-7 w-7 place-items-center rounded-lg border border-codiq-border text-codiq-text-secondary hover:bg-codiq-accent-soft"
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
        </span>
      </span>
      <textarea
        ref={area}
        aria-label={t("description.label")}
        data-testid="product-description"
        value={props.value}
        maxLength={4000}
        onChange={(event) => props.onChange(event.target.value)}
        rows={props.rows}
        className="w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3.5 py-2.5 text-sm text-codiq-text outline-none focus:border-codiq-accent"
      />
      {marked ? (
        <div className="mt-2 rounded-xl bg-codiq-canvas px-3.5 py-2.5">
          <p className="mb-1 text-[11px] font-bold text-codiq-text-muted">
            {t("description.preview")}
          </p>
          <RichDescription
            text={props.value}
            className="text-sm leading-7 text-codiq-text-secondary"
          />
        </div>
      ) : null}
    </div>
  );
}
