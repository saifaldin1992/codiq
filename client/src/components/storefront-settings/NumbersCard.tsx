/** ق-537 — may a shopper see how many are left of a product, and how many were sold? */
import { Hash } from "lucide-react";
import { Notice } from "@/components/ui/notice";
import { Switch } from "@/components/ui/switch";
import { arNumbersCard as words } from "@/i18n/ar-numbers-card";
import { SettingsCard, useSection, type Settings } from "./kit";

type CardProps = { settings: Settings; base: string; onSaved: (settings: Settings) => void };

const SWITCHES = [
  { field: "showStockLeft", name: words.left, hint: words.leftHint },
  { field: "showSoldCount", name: words.sold, hint: words.soldHint },
] as const;

export function NumbersCard({ settings, base, onSaved }: CardProps) {
  const { busy, error, save } = useSection(base, onSaved);
  return (
    <SettingsCard icon={Hash} title={words.title} hint={words.hint} testId="storefront-numbers">
      <ul className="space-y-4">
        {SWITCHES.map(({ field, name, hint }) => (
          <li key={field}>
            <label className="flex items-center gap-3 text-sm font-bold text-codiq-text-secondary">
              <Switch
                checked={settings[field]}
                disabled={busy}
                aria-label={name}
                onCheckedChange={(checked) => void save({ [field]: checked }, words.saved)}
              />
              {name}
            </label>
            <p className="mt-1 text-xs leading-6 text-codiq-text-muted">{hint}</p>
          </li>
        ))}
      </ul>
      <Notice tone="danger" size="sm" className="mt-2">
        {error}
      </Notice>
    </SettingsCard>
  );
}
