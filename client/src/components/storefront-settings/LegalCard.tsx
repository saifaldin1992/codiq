/** ق-505 — the store's legal name and licence number, for the foot of its pages. */
import { useEffect, useState, type FormEvent } from "react";
import { Stamp } from "lucide-react";
import { TextField } from "@/components/ui/field";
import { arStoreLegal as words } from "@/i18n/ar-store-legal";
import { label, SaveRow } from "./fields";
import { type Settings, SettingsCard, useSection } from "./kit";

type CardProps = { settings: Settings; base: string; onSaved: (settings: Settings) => void };

export function LegalCard({ settings, base, onSaved }: CardProps) {
  const [legalName, setLegalName] = useState(settings.legalName ?? "");
  const [licenceNumber, setLicenceNumber] = useState(settings.licenceNumber ?? "");
  const { busy, error, save } = useSection(base, onSaved);
  useEffect(() => {
    setLegalName(settings.legalName ?? "");
    setLicenceNumber(settings.licenceNumber ?? "");
  }, [settings.legalName, settings.licenceNumber]);
  return (
    <SettingsCard icon={Stamp} title={words.title} hint={words.hint} testId="storefront-legal">
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void save({ legalName, licenceNumber });
        }}
      >
        <label className={label}>
          {words.name}
          <TextField
            data-testid="legal-name"
            value={legalName}
            onChange={(event) => setLegalName(event.target.value)}
            maxLength={120}
            placeholder={words.nameHint}
          />
        </label>
        <label className={label}>
          {words.licence}
          <TextField
            data-testid="licence-number"
            value={licenceNumber}
            onChange={(event) => setLicenceNumber(event.target.value)}
            maxLength={60}
          />
        </label>
        <div className="sm:col-span-2">
          <SaveRow busy={busy} error={error} />
        </div>
      </form>
    </SettingsCard>
  );
}
