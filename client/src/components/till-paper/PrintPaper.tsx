/**
 * ق-521 — sends one paper to the printer. It is laid out unseen beside the page, measured, and the
 * printer is told its exact size: a roll has a width and no pages.
 */
import { type ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export type PrintJob = { id: number; paper: ReactNode };
const MM_PER_PX = 25.4 / 96;

function pageSize(box: HTMLElement) {
  const { width, height } = box.getBoundingClientRect();
  const mm = (px: number) => Math.ceil(px * MM_PER_PX);
  return `@page { size: ${mm(width)}mm ${mm(height) + 2}mm; margin: 0 }`;
}

export function PrintPaper({ job }: { job: PrintJob | null }) {
  const box = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLStyleElement>(null);
  const id = job?.id;
  useEffect(() => {
    if (id === undefined) return;
    let dropped = false;
    document.body.dataset.printOnly = "true";
    const pictures = Array.from(box.current?.querySelectorAll("img") ?? []);
    const ready = pictures.map((picture) => picture.decode().catch(() => undefined));
    void Promise.all(ready).then(() => {
      if (dropped || !box.current || !page.current) return;
      page.current.textContent = pageSize(box.current);
      window.print();
    });
    return () => {
      dropped = true;
      delete document.body.dataset.printOnly;
    };
  }, [id]);
  if (!job) return null;
  return createPortal(
    <div data-print-root aria-hidden="true" data-testid="till-print" className="cq-print-job">
      <style ref={page} />
      <div ref={box} className="w-fit">
        {job.paper}
      </div>
    </div>,
    document.body
  );
}
