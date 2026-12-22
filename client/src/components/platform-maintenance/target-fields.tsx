/** ق-386 — which merchant or which store a maintenance window or a service override is for. */
import { arSharedPieces as words } from "@/i18n/ar-shared-pieces";
import { TextField } from "@/components/ui/field";

const FIELDS = {
  merchant: { key: "merchantEmail", label: words.merchantEmail },
  store: { key: "storeSlug", label: words.storeSlug },
} as const;

type Form = { scope: string; merchantEmail: string; storeSlug: string };

export function TargetField(props: {
  form: Form;
  onChange: (change: Partial<Form>) => void;
  labelClass: string;
  /** Names the field for the tests: `window` gives `window-store`. */
  testPrefix: string;
}) {
  const { scope } = props.form;
  if (scope !== "merchant" && scope !== "store") return null;
  const { key, label } = FIELDS[scope];
  return (
    <label className="block">
      <span className={props.labelClass}>{label}</span>
      <TextField
        value={props.form[key]}
        onChange={(event) => props.onChange({ [key]: event.target.value })}
        dir="ltr"
        data-testid={`${props.testPrefix}-${scope}`}
      />
    </label>
  );
}
