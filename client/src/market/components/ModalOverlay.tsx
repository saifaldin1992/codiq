/**
 * The market's hand-built sheets and zoom: an `aria-modal` overlay hides the page from a screen
 * reader, so focus must go INTO it, stay there, leave with Escape, and come back to what opened
 * it. Before this, focus stayed on the hidden page and Escape did nothing — a keyboard user was
 * stuck behind his own sheet.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { useFocusTrap } from "@/hooks/useFocusTrap";

export function ModalOverlay(props: {
  label: string;
  onClose: () => void;
  className: string;
  testId?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useFocusTrap(box, props.onClose);
  // Back to what opened it: captured at the first render, before the trap moves focus inside.
  const opener = useRef(typeof document === "undefined" ? null : document.activeElement);
  useEffect(() => () => (opener.current as HTMLElement | null)?.focus?.(), []);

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
