/**
 * Ideas study ع-11 — one profile field edited in place: its value with a pencil; the pencil
 * turns it into an input with «حفظ» and «إلغاء» (Enter saves, Escape cancels).
 */
import { useState } from "react";
import { LoaderCircle, Pencil } from "lucide-react";
import { t } from "@/i18n";

type FieldProps = {
  name: string;
  label: string;
  value: string;
  onSave: (value: string) => Promise<boolean>;
};

export function EditableField({ name, label, value, onSave }: FieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div data-testid={`profile-field-${name}`} className="border-b border-codiq-border py-3">
      <p className="text-xs font-bold text-codiq-text-muted">{label}</p>
      {draft === null ? (
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="truncate text-sm font-bold text-codiq-text">{value || "—"}</span>
          <button
            type="button"
            data-testid={`profile-edit-${name}`}
            aria-label={t("profile.edit", { field: label })}
            onClick={() => setDraft(value)}
            className="rounded-lg p-1.5 text-codiq-text-muted hover:bg-codiq-canvas hover:text-codiq-accent"
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <FieldEditor
          name={name}
          label={label}
          draft={draft}
          onDraft={setDraft}
          onSave={async () => (await onSave(draft)) && setDraft(null)}
        />
      )}
    </div>
  );
}

/** The input with its two buttons; `onDraft(null)` leaves editing without saving. */
function FieldEditor(props: {
  name: string;
  label: string;
  draft: string;
  onDraft: (value: string | null) => void;
  onSave: () => Promise<unknown>;
}) {
  const { name, label, draft, onDraft, onSave } = props;
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    await onSave();
    setBusy(false);
  }
  return (
    <form
      data-editing
      className="mt-1.5 flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <input
        autoFocus
        aria-label={label}
        data-testid={`profile-input-${name}`}
        value={draft}
        maxLength={120}
        onChange={(event) => onDraft(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && onDraft(null)}
        className="min-w-0 flex-1 rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm text-codiq-text outline-none focus:border-codiq-accent"
      />
      <button
        type="submit"
        disabled={busy}
        data-testid={`profile-save-${name}`}
        className="rounded-xl bg-codiq-accent px-3 text-xs font-bold text-codiq-on-fill disabled:opacity-60"
      >
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : t("profile.save")}
      </button>
      <button
        type="button"
        onClick={() => onDraft(null)}
        className="rounded-xl border border-codiq-border px-3 text-xs font-bold text-codiq-text-secondary"
      >
        {t("profile.cancel")}
      </button>
    </form>
  );
}
