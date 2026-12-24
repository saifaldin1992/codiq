import { num } from "@/lib/locale";

/** What to do, in order: a number in a circle, and one sentence. */
export function NumberedSteps(props: { steps: string[]; testId?: string }) {
  return (
    <ol className="space-y-3" data-testid={props.testId}>
      {props.steps.map((step, at) => (
        <li key={step} className="flex items-start gap-3 text-sm leading-7 text-codiq-text">
          <span
            aria-hidden="true"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-codiq-accent-soft font-bold text-codiq-accent-on-soft"
          >
            {num(at + 1)}
          </span>
          {step}
        </li>
      ))}
    </ol>
  );
}
