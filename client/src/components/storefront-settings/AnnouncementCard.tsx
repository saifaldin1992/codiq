import { FormEvent, useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { TextField } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { label, SaveRow } from "./fields";
import { type Settings, SettingsCard, useSection } from "./kit";

export function AnnouncementCard({
  settings,
  base,
  onSaved,
}: {
  settings: Settings;
  base: string;
  onSaved: (settings: Settings) => void;
}) {
  const [text, setText] = useState(settings.announcementText ?? "");
  const [enabled, setEnabled] = useState(settings.announcementEnabled);
  const { busy, error, save } = useSection(base, onSaved);
  useEffect(() => {
    setText(settings.announcementText ?? "");
    setEnabled(settings.announcementEnabled);
  }, [settings.announcementText, settings.announcementEnabled]);
  return (
    <SettingsCard
      icon={Megaphone}
      title="شريط الإعلان"
      hint="جملة واحدة تتحرك فوق رأس المتجر — «التوصيل مجاني فوق ٥٠ ألف»، «العيد: آخر طلب الخميس». والتوصيل المجاني فوق مبلغ تضبطه أوّلاً من «أسعار التوصيل»."
      testId="storefront-announcement"
    >
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void save({ announcementText: text, announcementEnabled: enabled });
        }}
      >
        <label className={label}>
          نص الإعلان
          <TextField
            data-testid="announcement-text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={200}
            placeholder="اكتب جملة الإعلان…"
          />
        </label>
        <label className="mt-3 flex items-center gap-3 text-sm font-bold text-codiq-text-secondary">
          <Switch
            data-testid="announcement-switch"
            checked={enabled}
            onCheckedChange={setEnabled}
            aria-label="تشغيل شريط الإعلان"
          />
          {enabled ? "الشريط ظاهر لزبائنك" : "الشريط مخفي"}
        </label>
        <SaveRow busy={busy} error={error} />
      </form>
    </SettingsCard>
  );
}
