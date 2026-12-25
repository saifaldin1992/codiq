/**
 * ق-314 — the confirm dialog's face, split from confirm-dialog.tsx and loaded on the first
 * question (the host there keeps the promise API and the state).
 *
 * ق-491: before an act that cannot be taken back the question waits on «إلغاء», so a second Enter
 * or a hurried press does nothing.
 */
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { arAskFirst } from "@/i18n/ar-ask-first";
import type { Request } from "./confirm-dialog";

/** A listed question becomes its words, with the name of the thing in them. */
function inWords(request: Request | null): Request | null {
  if (!request?.about) return request;
  const { ask, detail, yes } = arAskFirst[request.about];
  const message = ask.replace("{name}", () => request.message);
  return { ...request, message, detail, confirmLabel: yes };
}

export default function ConfirmView({
  request: asked,
  text,
  setText,
  turn,
  close,
}: {
  request: Request | null;
  text: string;
  setText: (value: string) => void;
  turn: number;
  close: (value: boolean | string | null) => void;
}) {
  const request = inWords(asked);
  const no = request?.field ? null : false;
  const yes = request?.field ? text.trim() : true;

  return (
    <Dialog key={turn} open={request !== null} onOpenChange={(open) => !open && close(no)}>
      <DialogContent
        data-testid="confirm-dialog"
        showCloseButton={false}
        // An alert dialog: a click outside does not answer it (the click that opened it can
        // land there as it opens); Escape or «إلغاء» answers no.
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            close(yes);
          }}
        >
          <DialogHeader className="text-right sm:text-right">
            <DialogTitle className="leading-7">{request?.message}</DialogTitle>
            {request?.detail ? (
              <DialogDescription className="whitespace-pre-line leading-7">
                {request.detail}
              </DialogDescription>
            ) : null}
          </DialogHeader>
          {request?.field ? (
            <ConfirmField label={request.message} value={text} onChange={setText} />
          ) : null}
          <ConfirmButtons request={request} text={text} onCancel={() => close(no)} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmButtons({
  request,
  text,
  onCancel,
}: {
  request: Request | null;
  text: string;
  onCancel: () => void;
}) {
  const waits = request?.destructive || request?.final;
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-start">
      <Button
        type="submit"
        data-testid="confirm-accept"
        autoFocus={!request?.field && !waits}
        disabled={Boolean(request?.field) && !text.trim()}
        className={
          request?.destructive
            ? "bg-codiq-danger text-codiq-on-fill hover:bg-codiq-danger-hover"
            : ""
        }
      >
        {request?.confirmLabel ?? t("common.confirm")}
      </Button>
      <Button
        type="button"
        variant="outline"
        data-testid="confirm-cancel"
        autoFocus={waits && !request?.field}
        onClick={onCancel}
      >
        {request?.cancelLabel ?? t("common.cancel")}
      </Button>
    </div>
  );
}

function ConfirmField(props: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <input
      data-testid="confirm-text"
      aria-label={props.label}
      autoFocus
      value={props.value}
      onChange={(event) => props.onChange(event.target.value)}
      className="rounded-xl border border-codiq-field-line bg-codiq-surface px-3 py-2 text-codiq-text"
    />
  );
}
