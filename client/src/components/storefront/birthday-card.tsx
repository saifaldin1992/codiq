/**
 * Decision ق-316 (ت-6) — «تاريخ ميلادك» on the customer's preferences: optional, his own to give
 * and to take back. The merchant sees it in his customer directory; nothing is sent for it.
 */
import { useEffect, useState } from "react";
import { Cake } from "lucide-react";
import { t } from "@/i18n";
import { baghdadToday } from "@/lib/baghdad-time";
import { birthdayApi } from "@/lib/customer-birthday";
import { errorMessage } from "@/lib/storefront-api";

const BUTTON =
  "rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-50 " +
  "bg-[var(--storefront-accent)] text-codiq-on-fill hover:bg-[var(--storefront-accent-hover)]";
const FIELD =
  "h-10 rounded-xl border border-[var(--storefront-border)] bg-transparent px-3 text-sm " +
  "text-[var(--storefront-text)]";
const CLEAR = "text-sm font-bold text-[var(--storefront-muted)] underline disabled:opacity-50";

/** The saved date, the one being typed, and the save — read once from the server. */
function useBirthday(slug: string) {
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    birthdayApi
      .read(slug)
      .then((answer) => {
        setSaved(answer.birthDate);
        setValue(answer.birthDate ?? "");
      })
      .catch(() => undefined);
  }, [slug]);
  async function store(next: string | null) {
    setBusy(true);
    setMessage(null);
    try {
      const answer = await birthdayApi.save(slug, next);
      setSaved(answer.birthDate);
      setValue(answer.birthDate ?? "");
      setMessage(t(answer.birthDate ? "birthday.saved" : "birthday.cleared"));
    } catch (error) {
      setMessage(errorMessage(error) || t("birthday.failed"));
    } finally {
      setBusy(false);
    }
  }
  return { value, setValue, saved, busy, message, store };
}

export function BirthdayCard({ slug }: { slug: string }) {
  const { value, setValue, saved, busy, message, store } = useBirthday(slug);
  return (
    <li
      className="rounded-[22px] bg-[var(--storefront-surface)] p-4 shadow-sm"
      data-testid="preference-birthday"
    >
      <label
        htmlFor="birthday-input"
        className="flex items-center gap-2 font-bold text-[var(--storefront-text)]"
      >
        <Cake className="h-4 w-4 text-[var(--storefront-accent)]" />
        {t("birthday.title")}
      </label>
      <p className="mt-1 text-xs text-[var(--storefront-muted)]">{t("birthday.hint")}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          id="birthday-input"
          type="date"
          dir="ltr"
          value={value}
          max={baghdadToday()}
          min="1900-01-01"
          onChange={(event) => setValue(event.target.value)}
          className={FIELD}
        />
        <button
          type="button"
          className={BUTTON}
          disabled={busy || !value || value === saved}
          onClick={() => void store(value)}
        >
          {t("birthday.save")}
        </button>
        {saved ? (
          <button type="button" className={CLEAR} disabled={busy} onClick={() => void store(null)}>
            {t("birthday.clear")}
          </button>
        ) : null}
      </div>
      {message ? (
        <p role="status" className="mt-2 text-xs text-[var(--storefront-text)]">
          {message}
        </p>
      ) : null}
    </li>
  );
}
