/**
 * ق-386 — what surrounds a deletion on a merchant's screen: the confirmation sheet, then the bar
 * that offers to undo it. Products, categories, coupons and the team each wrote it out in full.
 */
import { useState } from "react";
import {
  DeleteConfirmSheet,
  type DeleteTarget,
  type SoftDeleteResponse,
  UndoBar,
} from "@/components/DeleteConfirmSheet";
import { Notice } from "@/components/ui/notice";



export function useDeletion() {
  const [target, setTarget] = useState<DeleteTarget | null>(null);
  const [undo, setUndo] = useState<{ result: SoftDeleteResponse; label: string } | null>(null);
  /** Opens the sheet; an undo still on offer for an earlier deletion goes. */
  const ask = (next: DeleteTarget) => {
    setUndo(null);
    setTarget(next);
  };
  return { target, setTarget, undo, setUndo, ask };
}

export function DeletionFlow(props: {
  storeSlug: string;
  deletion: ReturnType<typeof useDeletion>;
  /** Reads the list again: after a deletion, an undo, or hiding it instead. */
  reload: () => unknown;
  say: (words: string) => void;
  /** What to say once it is back, and once it was hidden rather than deleted. */
  restored: string;
  deactivated?: string;
  onDeleted?: (id: string) => void;
}) {
  const { target, setTarget, undo, setUndo } = props.deletion;
  const { deactivated } = props;
  return (
    <>
      {undo ? (
        <UndoBar
          result={undo.result}
          label={undo.label}
          storeSlug={props.storeSlug}
          onUndone={() => {
            setUndo(null);
            void props.reload();
            props.say(props.restored);
          }}
          onDismiss={() => setUndo(null)}
        />
      ) : null}
      {target ? (
        <DeleteConfirmSheet
          storeSlug={props.storeSlug}
          target={target}
          onClose={() => setTarget(null)}
          onDeleted={(result) => {
            props.onDeleted?.(target.id);
            setUndo({ result, label: target.label });
            void props.reload();
          }}
          onDeactivated={
            deactivated
              ? () => {
                  void props.reload();
                  props.say(deactivated);
                }
              : undefined
          }
        />
      ) : null}
    </>
  );
}

const SAID =
  "rounded-2xl border border-codiq-border-strong bg-codiq-canvas px-4 py-3 text-sm " +
  "text-codiq-text-secondary";

/** What the line says: how it went, or why it was refused. */
export type Said = string | { refused: string } | null;
export const refusal = (error: unknown, otherwise: string): Said => ({
  refused: error instanceof Error ? error.message : otherwise,
});

/** The line that says how the last action went, on the screens above. */
export function SaidLine({ children, className = "" }: { children: Said; className?: string }) {
  if (!children) return null;
  if (typeof children !== "string")
    return (
      <Notice tone="danger" className={className}>
        {children.refused}
      </Notice>
    );
  return (
    <div role="status" className={`${SAID} ${className}`.trim()}>
      {children}
    </div>
  );
}
