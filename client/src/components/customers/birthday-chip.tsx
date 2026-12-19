/**
 * Decision ق-316 — the birthday a customer gave, on his directory row: the day and month, and
 * a warmer chip when it is close, so the merchant can reach out himself. Nothing is sent for it.
 */
import { t } from "@/i18n";
import { dayForDisplay } from "@/lib/baghdad-time";
import { daysToBirthday } from "@/lib/customer-birthday";
import { LOCALE } from "@/lib/locale";

const dayMonth = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long" });
const SOON_DAYS = 7;

export function BirthdayChip({ birthDate }: { birthDate: string }) {
  const days = daysToBirthday(birthDate);
  const date = dayMonth.format(dayForDisplay(birthDate));
  const soon = days <= SOON_DAYS;
  const text =
    days === 0
      ? t("birthday.rowToday")
      : soon
        ? t("birthday.rowSoon", { date, days })
        : t("birthday.row", { date });
  return (
    <span
      data-testid="customer-birthday"
      className={`rounded-full px-2.5 py-1 ${
        soon
          ? "bg-codiq-accent-soft text-codiq-accent-on-soft"
          : "bg-codiq-neutral-soft text-codiq-text-muted"
      }`}
    >
      {text}
    </span>
  );
}
