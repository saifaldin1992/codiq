/**
 * المرحلة 21-هـ (ق-28) — the app's own confirm and prompt, replacing
 * `window.confirm` / `window.prompt` (pnpm dialogs:guard keeps them out).
 *
 * One dialog is mounted once, in App, as <ConfirmHost />. Any screen asks with
 * `await askConfirm(...)` or `await askText(...)` — a promise, so a call site
 * changes one word and keeps its shape, and a screen does not have to mount
 * anything. The dialog traps focus, closes on Escape (which answers «no») but
 * not on a click outside, and returns focus to the button that opened it.
 */
import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

type Options = {
  /** The button that says yes; «تأكيد» unless the act has a better name. */
  confirmLabel?: string;
  /** A delete or another act that cannot be taken back: the button is red. */
  destructive?: boolean;
  /** A second line under the question. */
  detail?: string;
};
type Request = Options & {
  message: string;
  /** Set when the dialog asks for a line of text (the old `window.prompt`). */
  field?: true;
  answer: (value: boolean | string | null) => void;
};

let show: ((request: Request) => void) | null = null;

function ask(request: Omit<Request, "answer">): Promise<boolean | string | null> {
  return new Promise((resolve) => {
    // No host mounted (a test rendering one screen alone): say no, never act.
    if (!show) return resolve(request.field ? null : false);
    show({ ...request, answer: resolve });
  });
}

/** Ask a yes/no question. Resolves true only when the person presses the button. */
export function askConfirm(message: string, options: Options = {}): Promise<boolean> {
  return ask({ message, ...options }) as Promise<boolean>;
}

/** A delete or removal: the button names the act and is red. */
export function askDelete(message: string, confirmLabel = t("common.delete")): Promise<boolean> {
  return askConfirm(message, { confirmLabel, destructive: true });
}

/** Ask for a line of text. Resolves the text, or null when the person cancels. */
export function askText(message: string, options: Options = {}): Promise<string | null> {
  return ask({ message, field: true, ...options }) as Promise<string | null>;
}

/** The question on screen, and a fresh key for each one. */
function useAsked() {
  const [request, setRequest] = useState<Request | null>(null);
  const [text, setText] = useState("");
  const answered = useRef(false);
  // Each question mounts a fresh dialog: Radix portals the overlay and the content apart,
  // and reopening one still closing put the new overlay over the old content.
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    show = (next) => {
      answered.current = false;
      setText("");
      setRequest(next);
      setAsked((count) => count + 1);
    };
    return () => {
      show = null;
    };
  }, []);

  return { request, setRequest, text, setText, answered, asked };
}

export function ConfirmHost() {
  const { request, setRequest, text, setText, answered, asked } = useAsked();
  const close = (value: boolean | string | null) => {
    if (!request || answered.current) return;
    answered.current = true;
    request.answer(value);
    setRequest(null);
  };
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
            ? "rounded-xl bg-codiq-danger text-white hover:bg-codiq-danger-hover"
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
