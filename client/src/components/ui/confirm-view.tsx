/**
 * ق-314 — the confirm dialog's face, split from confirm-dialog.tsx and loaded on the first
 * question (the host there keeps the promise API and the state). Behaviour unchanged.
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
import type { Request } from "./confirm-dialog";

export default function ConfirmView({
  request,
  text,
  setText,
  asked,
  close,
}: {
  request: Request | null;
  text: string;
  setText: (value: string) => void;
  asked: number;
  close: (value: boolean | string | null) => void;
}) {
  const no = request?.field ? null : false;
  const yes = request?.field ? text.trim() : true;

  return (
    <Dialog key={asked} open={request !== null} onOpenChange={(open) => !open && close(no)}>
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
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-start">
      <Button
        type="submit"
        data-testid="confirm-accept"
        autoFocus={!request?.field}
        disabled={Boolean(request?.field) && !text.trim()}
        className={
          request?.destructive
            ? "rounded-xl bg-codiq-danger text-codiq-on-fill hover:bg-codiq-danger-hover"
            : "rounded-xl"
        }
      >
        {request?.confirmLabel ?? t("common.confirm")}
      </Button>
      <Button
        type="button"
        variant="outline"
        data-testid="confirm-cancel"
        className="rounded-xl"
        onClick={onCancel}
      >
        {t("common.cancel")}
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
      className="rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-codiq-text"
    />
  );
}
