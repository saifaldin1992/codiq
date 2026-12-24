/** ق-493 — the two short forms under an order's internal notes, for whoever may write there. */
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextAreaField, TextField } from "@/components/ui/field";
import { t } from "@/i18n";
import { ORDER_NOTE_MAX_LENGTH, ORDER_TAG_MAX_LENGTH } from "./shared";

type DraftProps = { draft: string; setDraft: (next: string) => void; onAdd: () => void };

export function NewTag({ draft, setDraft, disabled, onAdd }: DraftProps & { disabled: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <TextField
        value={draft}
        maxLength={ORDER_TAG_MAX_LENGTH}
        aria-label={t("orderInternal.tagName")}
        data-testid="order-tag-input"
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onAdd();
          }
        }}
        placeholder={t("orderInternal.tagHint", { max: ORDER_TAG_MAX_LENGTH })}
        fieldSize="sm"
        className="w-48"
      />
      <Button
        type="button"
        size="sm"
        disabled={disabled}
        data-testid="order-tag-add"
        onClick={onAdd}
        className="bg-codiq-accent-strong hover:bg-codiq-accent-strong"
      >
        {t("orderInternal.tagAdd")}
      </Button>
    </div>
  );
}

export function NewNote({ draft, setDraft, busy, onAdd }: DraftProps & { busy: boolean }) {
  return (
    <div className="mt-3">
      <TextAreaField
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        maxLength={ORDER_NOTE_MAX_LENGTH}
        rows={2}
        aria-label={t("orderInternal.noteName")}
        data-testid="order-note-input"
        placeholder={t("orderInternal.noteHint")}
      />
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-[11px] text-codiq-text-muted">
          {t("count.of", { n: draft.length, max: ORDER_NOTE_MAX_LENGTH })}
        </span>
        <Button
          type="button"
          size="sm"
          disabled={busy || !draft.trim()}
          data-testid="order-note-add"
          onClick={onAdd}
          className="bg-codiq-accent hover:bg-codiq-accent-hover"
        >
          {busy ? <LoaderCircle className="ml-1 h-3.5 w-3.5 animate-spin" /> : null}
          {t("orderInternal.noteAdd")}
        </Button>
      </div>
    </div>
  );
}
