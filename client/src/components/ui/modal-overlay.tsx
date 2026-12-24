/**
 * A hand-built sheet or zoom, the market's and the stores': an `aria-modal` overlay hides the page
 * from a screen reader, so focus must go INTO it, stay there, leave with Escape, and come back to
 * what opened it. Without that, focus stays on the hidden page and Escape does nothing: a keyboard
 * user is stuck behind his own sheet.
 */
import { useRef, type ReactNode } from "react";
import { useFocusTrap, useReturnFocus } from "@/hooks/useFocusTrap";

export function ModalOverlay(props: {
  label: string;
  onClose: () => void;
  className: string;
  testId?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useFocusTrap(box, props.onClose);
  useReturnFocus();

  return (
    <div
      ref={box}
      tabIndex={-1}
      className={`${props.className} outline-none`}
      role="dialog"
      aria-modal="true"
      aria-label={props.label}
      onClick={props.onClose}
      data-testid={props.testId}
    >
      {props.children}
    </div>
  );
}
