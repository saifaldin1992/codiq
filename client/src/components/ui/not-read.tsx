/**
 * ق-480 — in place of a form whose saved values did not arrive: why, and a button to ask again.
 * The form is not drawn empty: saving it would replace what is saved with nothing.
 */
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";

export function NotRead(props: { why: string; onRetry: () => void; testId?: string }) {
  return (
    <div className="space-y-3">
      <Notice tone="danger" testId={props.testId}>
        {props.why}
      </Notice>
      <Button type="button" variant="outline" size="sm" onClick={props.onRetry}>
        {t("net.retry")}
      </Button>
    </div>
  );
}

/** ق-494: in place of one panel (`usePanelRead`), named so that he knows which. */
export function PanelNotRead(props: { of: string; why: string | null; onRetry: () => unknown }) {
  if (!props.why) return null;
  return (
    <NotRead
      why={t("net.panelNotRead", { panel: props.of, why: props.why })}
      onRetry={() => void props.onRetry()}
      testId="panel-not-read"
    />
  );
}
