import { useId, type ComponentProps, type ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

type Wired = Pick<ComponentProps<"input">, "id" | "aria-describedby" | "aria-invalid"> & {
  className: string;
};

/**
 * One box of the sign-up form: its name, the field, and one line under it — what to write, or what
 * is wrong with what was written. The line is tied to the field for a screen reader.
 */
export function FormBox(props: {
  label: string;
  hint?: ReactNode;
  problem?: ReactNode;
  testId: string;
  field: (wired: Wired) => ReactNode;
}) {
  const id = useId();
  const { label, hint, problem, testId } = props;
  const line = `${id}-line`;
  return (
    <div className="space-y-1.5" data-box={testId}>
      <label htmlFor={id} className="block text-sm font-semibold text-codiq-text">
        {label}
      </label>
      {props.field({
        id,
        "aria-invalid": problem ? true : undefined,
        "aria-describedby": problem || hint ? line : undefined,
        className: cn("h-11 text-base md:text-sm", problem && "border-codiq-danger"),
      })}
      {problem ? (
        <p
          id={line}
          data-testid={`${testId}-problem`}
          className="flex items-start gap-1.5 text-xs leading-5 text-codiq-danger"
        >
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0">{problem}</span>
        </p>
      ) : hint ? (
        <p id={line} className="text-xs leading-5 text-codiq-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
