/**
 * المرحلة 21-هـ — the dashboards' phone menu (owner, platform staff, merchant, store staff),
 * once instead of five copies. Closed, it is parked off screen and `inert`, so Tab never walks
 * into links nobody can see. Open, it is a modal: focus goes in and stays (useFocusTrap),
 * Escape or the scrim closes it, and focus goes back to the button that opened it.
 */
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFocusTrap } from "@/hooks/useFocusTrap";

const PANEL = [
  "fixed inset-y-0 right-0 z-50 border-l border-codiq-border bg-codiq-surface lg:hidden",
  "transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]",
].join(" ");

export function MobileDrawer(props: {
  open: boolean;
  onClose: () => void;
  /** The panel's width class, e.g. "w-[310px]". */
  widthClass: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const slide = props.open ? "translate-x-0" : "translate-x-full";
  return (
    <>
      {props.open ? (
        <button
          type="button"
          tabIndex={-1}
          onClick={props.onClose}
          className="fixed inset-0 z-40 bg-codiq-scrim/20 lg:hidden"
          aria-label="إغلاق القائمة"
        />
      ) : null}
      <aside
        ref={box}
        inert={!props.open}
        role={props.open ? "dialog" : undefined}
        aria-modal={props.open ? true : undefined}
        aria-label="القائمة"
        className={`${PANEL} ${props.widthClass} ${slide}`}
      >
        {props.open ? <TrapWhileOpen box={box} onClose={props.onClose} /> : null}
        <div className="absolute left-3 top-3 z-10">
          <Button variant="ghost" size="icon" onClick={props.onClose} aria-label="إغلاق القائمة">
            <X className="h-5 w-5" />
          </Button>
        </div>
        {props.children}
      </aside>
    </>
  );
}

/** Mounted only while the drawer is open: traps focus, and hands it back on close. */
function TrapWhileOpen(props: { box: RefObject<HTMLElement | null>; onClose: () => void }) {
  const { box, onClose } = props;
  // What opened it, captured before the trap moves focus inside.
  const opener = useRef(typeof document === "undefined" ? null : document.activeElement);
  useFocusTrap(box, onClose);
  useEffect(() => () => (opener.current as HTMLElement | null)?.focus?.(), []);
  return null;
}
