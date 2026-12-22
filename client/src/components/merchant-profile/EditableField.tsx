/**
 * Ideas study ع-11 — one profile field edited in place: its value with a pencil; the pencil
 * turns it into an input with «حفظ» and «إلغاء» (Enter saves, Escape cancels).
 */
import { useState } from "react";
import { LoaderCircle, Pencil } from "lucide-react";
import { t } from "@/i18n";
import { TextField } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";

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
          <IconButton
            icon={Pencil}
            data-testid={`profile-edit-${name}`}
            label={t("profile.edit", { field: label })}
            onClick={() => setDraft(value)}
          />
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
      <TextField
        autoFocus
        aria-label={label}
        data-testid={`profile-input-${name}`}
        value={draft}
        maxLength={120}
        onChange={(event) => onDraft(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && onDraft(null)}
        className="min-w-0 flex-1"
      />
      <Button
        size="xs"
        type="submit"
        disabled={busy}
        data-testid={`profile-save-${name}`}
        className="rounded-xl"
      >
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : t("profile.save")}
      </Button>
      <Button
        variant="outline"
        size="xs"
        type="button"
        onClick={() => onDraft(null)}
        className="rounded-xl"
      >
        {t("profile.cancel")}
      </Button>
    </form>
  );
}
