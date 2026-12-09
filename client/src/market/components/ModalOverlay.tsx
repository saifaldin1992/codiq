/**
 * The market's hand-built sheets and zoom: an `aria-modal` overlay hides the page from a screen
 * reader, so focus must go INTO it, stay there, leave with Escape, and come back to what opened
 * it. Before this, focus stayed on the hidden page and Escape did nothing — a keyboard user was
 * stuck behind his own sheet.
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
