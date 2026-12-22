/** The merchant home's «from — to»: two dates, each kept on its own side of the other. */
import { TextField } from "@/components/ui/field";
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
          <TextField
            type="date"
            {...day}
            onChange={(event) => set(event.target.value)}
            fieldSize="sm"
            className="w-auto font-semibold"
          />
        </label>
      ))}
    </form>
  );
}
