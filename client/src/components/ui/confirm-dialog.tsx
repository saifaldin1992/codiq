/**
 * المرحلة 21-هـ (ق-28) — the app's own confirm and prompt, replacing
 * `window.confirm` / `window.prompt` (pnpm dialogs:guard keeps them out).
 *
 * One dialog is mounted once, in App, as <ConfirmHost />. Any screen asks with
 * `await askConfirm(...)` or `await askText(...)` — a promise, so a call site
 * changes one word and keeps its shape, and a screen does not have to mount
 * anything. `askFirst("reel")` is the question for a listed act that cannot be taken back
 * (ق-491, i18n/ar-ask-first.ts); its words load with the dialog.
 *
 * The dialog traps focus, closes on Escape (which answers «no») but
 * not on a click outside, and returns focus to the button that opened it.
 */
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import type { AskFirst } from "@/i18n/ar-ask-first";
import { readAnswered, readUnanswered } from "@/lib/connection";
import { arrive } from "@/lib/lazy-page";

// ق-314: the dialog (Radix, focus trap, scroll lock) is fetched the first time a question is
// asked, not with the landing page: most visits never ask one.
const loadView = () => import("./confirm-view");
const ConfirmView = lazy(loadView);

type Options = {
  /** The button that says yes; «تأكيد» unless the act has a better name. */
  confirmLabel?: string;
  /** The button that says no; «إلغاء» unless the question itself is about cancelling. */
  cancelLabel?: string;
  /** A delete or another act that cannot be taken back: the button is red. */
  destructive?: boolean;
  /** Not a loss, but nothing takes it back: the question waits on «إلغاء» (ق-491). */
  final?: boolean;
  /** A second line under the question. */
  detail?: string;
};
export type Request = Options & {
  /** The words, or which of the listed questions it is and the name of the thing in it. */
  message: string;
  about?: AskFirst;
  /** Set when the dialog asks for a line of text (the old `window.prompt`). */
  field?: true;
  answer: (value: boolean | string | null) => void;
};

let show: ((request: Request) => void) | null = null;

async function ask(request: Omit<Request, "answer">): Promise<boolean | string | null> {
  try {
    await arrive(loadView);
    readAnswered("confirm-view");
  } catch {
    // The question itself could not come: nothing is done, and the bar says why (G-03).
    readUnanswered("confirm-view", t("net.offline"));
    return request.field ? null : false;
  }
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

/** ق-491: one of the listed questions, on the thing called `name`. */
export function askFirst(about: AskFirst, name = ""): Promise<boolean> {
  return ask({ about, message: name, destructive: true }) as Promise<boolean>;
}

/** The same, answered with the reason for it: the act waits until one is written (ق-510). */
export function askFirstWhy(about: AskFirst, name = ""): Promise<string | null> {
  return ask({ about, message: name, destructive: true, field: true }) as Promise<string | null>;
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
  // Never asked yet: nothing to mount. Once asked, it stays mounted so a closing dialog animates.
  if (asked === 0) return null;
  return (
    <Suspense fallback={null}>
      <ConfirmView request={request} text={text} setText={setText} turn={asked} close={close} />
    </Suspense>
  );
}
