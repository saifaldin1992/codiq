/** ق-386, ق-498 — which merchant or store a maintenance window or a service override is for. */
import "@/i18n/for-platform-acts"; // first: its words
import { useState } from "react";
import { type Target, TargetPicker } from "@/components/platform-target";
import { t } from "@/i18n";

const FIELDS = { merchant: "merchantEmail", store: "storeSlug" } as const;

type Form = { scope: string; merchantEmail: string; storeSlug: string };

export function TargetField(props: {
  form: Form;
  onChange: (change: Partial<Form>) => void;
  labelClass: string;
  /** Names the field for the tests: `window` gives `window-store`. */
  testPrefix: string;
}) {
  const [target, setTarget] = useState<Target | null>(null);
  const { scope } = props.form;
  if (scope !== "merchant" && scope !== "store") return null;
  const key = FIELDS[scope];
  return (
    <div>
      <span className={props.labelClass}>{t(`target.${scope}`)}</span>
      <TargetPicker
        kind={scope}
        target={target?.value === props.form[key] ? target : null}
        onChange={(chosen) => {
          setTarget(chosen);
          props.onChange({ [key]: chosen?.value ?? "" });
        }}
        testId={`${props.testPrefix}-${scope}`}
      />
    </div>
  );
}
