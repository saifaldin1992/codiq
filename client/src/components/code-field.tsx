/** The six digits of a code, wherever one is typed (ق-515، ق-519). */
import { useId } from "react";
import { TextField } from "@/components/ui/field";

/** His keyboard's digits are digits too. */
export const sixDigits = (code: string) =>
  code.match(/[0-9\u0660-\u0669\u06f0-\u06f9]/g)?.length === 6;

export function CodeField(props: {
  label: string;
  value: string;
  onChange: (code: string) => void;
  testId: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs font-bold text-codiq-text-secondary">
        {props.label}
      </label>
      <TextField
        id={id}
        autoFocus
        dir="ltr"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={12}
        className="text-center text-lg font-black tracking-[0.4em]"
        data-testid={props.testId}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </div>
  );
}
