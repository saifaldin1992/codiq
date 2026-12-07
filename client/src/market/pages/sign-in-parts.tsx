/** What the market sign-in screens share: fields, the refusal line, one request at a time. */
import { useId, useState, type ReactNode } from "react";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordInputWithMeter } from "@/components/ui/password-input-with-meter";
import { CircleAlert, LoaderCircle } from "lucide-react";

const field =
  "w-full rounded-2xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm text-[var(--codiq-text)]";
export const primary =
  "w-full rounded-full bg-[var(--codiq-accent)] py-3 text-sm font-black text-[var(--codiq-surface)] disabled:opacity-50";
export const quiet = "w-full text-xs font-bold text-[var(--codiq-accent)]";

export function Problem({ text }: { text: string | null }) {
  return text ? (
    <p
      className="flex items-center gap-2 rounded-2xl bg-[var(--codiq-danger-soft)] px-3 py-2 text-xs font-semibold text-[var(--codiq-danger)]"
      data-testid="market-account-error"
    >
      <CircleAlert className="h-4 w-4 shrink-0" /> {text}
    </p>
  ) : null;
}

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  testId: string;
  kind?: "tel" | "email" | "password" | "new-password" | "name";
};

const KINDS = {
  tel: {
    type: "text",
    inputMode: "tel",
    autoComplete: "tel",
    dir: "ltr",
    placeholder: "07701234567",
  },
  email: { type: "email", autoComplete: "email", dir: "ltr" },
  name: { type: "text", autoComplete: "name" },
} as const;

/**
 * A labelled input; `kind` sets the keyboard, autofill and direction. Passwords use the platform's
 * own field (reveal toggle; the strength bar where one is chosen), bound to the label by id.
 */
export function TextField({ label, value, onChange, testId, kind = "name" }: FieldProps) {
  const id = useId();
  const shared = {
    id,
    value,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    className: field,
    "data-testid": testId,
  };
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs font-bold text-[var(--codiq-text-secondary)]">
        {label}
      </label>
      {kind === "password" ? (
        <PasswordInput {...shared} autoComplete="current-password" dir="ltr" />
      ) : kind === "new-password" ? (
        <PasswordInputWithMeter {...shared} autoComplete="new-password" dir="ltr" />
      ) : (
        <input {...shared} {...KINDS[kind]} />
      )}
    </div>
  );
}

export function SubmitButton(props: {
  busy: boolean;
  ready: boolean;
  testId: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={props.busy || !props.ready}
      className={primary}
      data-testid={props.testId}
    >
      {props.busy ? <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" /> : null}{" "}
      {props.children}
    </button>
  );
}

/** One request at a time, its Arabic refusal on screen. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setFailure(null);
    try {
      await work();
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, failure, run };
}

/** A form that submits without a page load. */
export function Form({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="space-y-3"
    >
      {children}
    </form>
  );
}
