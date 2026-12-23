/**
 * ق-374 — the one line that says how an action went: a refusal, a success, a warning. It was
 * copied into some 140 places, and nearly all of them were silent to a screen reader. Here a
 * refusal is announced at once (`alert`) and the rest politely (`status`), by construction.
 *
 * With nothing to say it draws nothing: `<Notice tone="danger">{failure}</Notice>` is the whole of
 * it, no condition around it.
 *
 * `size="sm"` is the market's and the small cards'; `icon` is for a line about one thing
 * (delivery). `className` places it (margins, columns): colours and shape are not the caller's.
 */
import { CircleAlert, CircleCheck, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

const TONES = {
  danger: "bg-codiq-danger-soft text-codiq-danger",
  success: "bg-codiq-success-soft text-codiq-success",
  warning: "bg-codiq-warning-soft text-codiq-warning",
};
const SIZES = { md: "px-4 py-3 text-sm", sm: "px-3 py-2 text-xs" };

export function Notice(props: {
  tone: keyof typeof TONES;
  children: ReactNode;
  size?: keyof typeof SIZES;
  icon?: LucideIcon;
  className?: string;
  testId?: string;
}) {
  if (!props.children) return null;
  const Icon = props.icon ?? (props.tone === "success" ? CircleCheck : CircleAlert);
  const look = `${SIZES[props.size ?? "md"]} ${TONES[props.tone]} ${props.className ?? ""}`;
  return (
    <p
      role={props.tone === "danger" ? "alert" : "status"}
      className={`flex items-center gap-2 rounded-2xl font-semibold ${look}`.trim()}
      data-testid={props.testId}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0">{props.children}</span>
    </p>
  );
}
