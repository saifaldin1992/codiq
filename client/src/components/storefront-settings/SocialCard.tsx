import { FormEvent, useEffect, useState } from "react";
import { Share2 } from "lucide-react";
import { TextField } from "@/components/ui/field";
import { label, SaveRow } from "./fields";
import { type Settings, SettingsCard, useSection } from "./kit";

export function SocialCard({
  settings,
  base,
  onSaved,
}: {
  settings: Settings;
  base: string;
  onSaved: (settings: Settings) => void;
}) {
  const of = (source: Settings) => ({
    socialInstagram: source.socialInstagram ?? "",
    socialFacebook: source.socialFacebook ?? "",
    socialTiktok: source.socialTiktok ?? "",
    socialX: source.socialX ?? "",
    socialSnapchat: source.socialSnapchat ?? "",
    socialYoutube: source.socialYoutube ?? "",
  });
  const [form, setForm] = useState(() => of(settings));
  const { busy, error, save } = useSection(base, onSaved);
  useEffect(() => {
    setForm(of(settings));
    // The fields, not the object: saving another card must not undo what is typed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    settings.socialInstagram,
    settings.socialFacebook,
    settings.socialTiktok,
    settings.socialX,
    settings.socialSnapchat,
    settings.socialYoutube,
  ]);
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));
  return (
    <SettingsCard
      icon={Share2}
      title="حسابات التواصل الاجتماعي"
      hint="اسم المستخدم فقط — بلا رابط. تظهر أيقوناتها في تذييل المتجر."
      testId="storefront-social"
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void save(form);
        }}
      >
        <label className={label}>
          إنستغرام
          <TextField
            data-testid="social-instagram"
            value={form.socialInstagram}
            onChange={set("socialInstagram")}
            dir="ltr"
            placeholder="username"
          />
        </label>
        <label className={label}>
          فيسبوك
          <TextField
            value={form.socialFacebook}
            onChange={set("socialFacebook")}
            dir="ltr"
            placeholder="page.name"
          />
        </label>
        <label className={label}>
          تيك توك
          <TextField
            value={form.socialTiktok}
            onChange={set("socialTiktok")}
            dir="ltr"
            placeholder="username"
          />
        </label>
        <label className={label}>
          إكس
          <TextField
            value={form.socialX}
            onChange={set("socialX")}
            dir="ltr"
            placeholder="username"
          />
        </label>
        <label className={label}>
          سناب شات
          <TextField
            data-testid="social-snapchat"
            value={form.socialSnapchat}
            onChange={set("socialSnapchat")}
            dir="ltr"
            placeholder="username"
          />
        </label>
        <label className={label}>
          يوتيوب
          <TextField
            data-testid="social-youtube"
            value={form.socialYoutube}
            onChange={set("socialYoutube")}
            dir="ltr"
            placeholder="channel"
          />
        </label>
        <div className="sm:col-span-2">
          <SaveRow busy={busy} error={error} />
        </div>
      </form>
    </SettingsCard>
  );
}
