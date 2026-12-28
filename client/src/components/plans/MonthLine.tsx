/** ق-504, ق-560 — a count that fills with the month, in one line over the dashboard. */
import { CircleAlert, TriangleAlert } from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useStorePage } from "@/lib/may";
import { cn } from "@/lib/utils";
import { NEXT_PLAN } from "./NextPlan";

export function MonthLine(props: {
  /** `order-limit`, `till-month`: the line's own name, before its level. */
  name: string;
  level: string;
  /** It is full: nothing more is taken. */
  full: boolean;
  title: string;
  text: string;
  /** What the button to the plans says; null when no plan would take him further. */
  raise: string | null;
  storeSlug: string;
}) {
  const [, navigate] = useLocation();
  const plansPage = useStorePage(props.storeSlug)("settings/subscription");
  const Mark = props.full ? CircleAlert : TriangleAlert;
  const toNextPlan = () => {
    const card = document.getElementById(NEXT_PLAN);
    if (card) card.scrollIntoView({ block: "center" });
    else navigate(plansPage);
  };
  return (
    <div
      role={props.full ? "alert" : "status"}
      data-testid={`${props.name}-${props.level}`}
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm",
        props.full
          ? "bg-codiq-danger-soft text-codiq-danger"
          : "bg-codiq-warning-soft text-codiq-warning"
      )}
    >
      <Mark className="h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-bold">{props.title}</p>
        <p className="mt-0.5 leading-6">{props.text}</p>
      </div>
      {props.raise ? (
        <Button size="sm" onClick={toNextPlan} data-testid={`${props.name}-raise`}>
          {props.raise}
        </Button>
      ) : null}
    </div>
  );
}
