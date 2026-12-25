/** The merchant home's «from — to»: two dates, each kept on its own side of the other. */
import { DateField } from "@/components/ui/date-field";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";

export function DateRangeForm(props: {
  from: string;
  to: string;
  setFrom: (day: string) => void;
  setTo: (day: string) => void;
  submit: () => void;
}) {
  const { from, to, setFrom, setTo } = props;
  const ends = [
    { label: t("dateRange.from"), value: from, max: to, set: setFrom },
    { label: t("dateRange.to"), value: to, min: from, set: setTo },
  ];
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        props.submit();
      }}
      aria-label={t("dateRange.label")}
    >
      {ends.map(({ label, set, ...day }) => (
        <label
          key={label}
          className="flex items-center gap-1.5 text-xs font-bold text-codiq-text-secondary"
        >
          {label}
          <DateField
            type="date"
            {...day}
            onChange={(event) => set(event.target.value)}
            fieldSize="sm"
            className="font-semibold"
          />
        </label>
      ))}
    </form>
  );
}

/** Said in place of what the days would have shown, while one of them is not chosen. */
export function PickBothDays() {
  return (
    <Notice tone="warning" className="mt-4">
      {t("dateRange.pick")}
    </Notice>
  );
}
