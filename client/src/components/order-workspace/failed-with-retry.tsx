/** ق-386 — a refusal with a button to ask again; nothing when there is none. */
import { Button } from "@/components/ui/button";
import { Notice } from "./shared";

export function FailedWithRetry(props: {
  words: string | null;
  label: string;
  onRetry: () => void;
}) {
  if (!props.words) return null;
  return (
    <Notice kind="error">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>{props.words}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={props.onRetry}
          className="border-codiq-danger-border text-codiq-danger-hover"
        >
          {props.label}
        </Button>
      </div>
    </Notice>
  );
}
