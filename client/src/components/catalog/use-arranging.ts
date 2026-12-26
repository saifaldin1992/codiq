/**
 * ق-535 — arranging a tree by its handles, with a finger or a mouse. While he drags, the list moves
 * under him; it is sent once he lets go.
 */
import { useEffect, useRef, useState } from "react";
import { movedTo, siblingAbove, siblingAt } from "@/lib/category-order";

type Node = { id: string; parentCategoryId?: string | null };

/** The row under the pointer, once the pointer is past its middle on the way there. */
function rowUnder(event: PointerEvent, passed: (id: string, below: boolean) => boolean) {
  const under = document.elementFromPoint(event.clientX, event.clientY);
  const row = under?.closest<HTMLElement>("[data-category]");
  if (!row?.dataset.category) return null;
  const { top, height } = row.getBoundingClientRect();
  return passed(row.dataset.category, event.clientY > top + height / 2)
    ? row.dataset.category
    : null;
}

export function useArranging<T extends Node>(rows: T[], onArranged: (rows: T[]) => void) {
  const [moving, setMoving] = useState<{ id: string; rows: T[] } | null>(null);
  const now = useRef(moving);
  now.current = moving;
  const done = useRef(onArranged);
  done.current = onArranged;
  const dragged = moving?.id;
  useEffect(() => {
    if (!dragged) return;
    const move = (event: PointerEvent) => {
      const held = now.current;
      const one = held?.rows.find((row) => row.id === dragged);
      if (!held || !one) return;
      const place = (id: string) => held.rows.findIndex((row) => row.id === id);
      const id = rowUnder(event, (over, below) => below === place(over) > place(dragged));
      const over = id ? siblingAbove(held.rows, one, id) : null;
      if (over) setMoving({ id: dragged, rows: movedTo(held.rows, dragged, over.id) });
    };
    const drop = () => {
      if (now.current) done.current(now.current.rows);
      setMoving(null);
    };
    const leave = () => setMoving(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", leave);
    };
  }, [dragged]);
  const shown = moving?.rows ?? rows;
  return {
    rows: shown,
    dragged,
    grab: (id: string) => setMoving({ id, rows }),
    /** One place up (-1) or down (1). */
    step: (id: string, by: number) => {
      const over = siblingAt(shown, id, by);
      if (over) onArranged(movedTo(shown, id, over.id));
    },
    canStep: (id: string, by: number) => siblingAt(shown, id, by) !== null,
  };
}
