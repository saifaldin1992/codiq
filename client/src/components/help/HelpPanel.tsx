import "@/i18n/for-help"; // first: its words
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { Card } from "@/components/ui/card";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useWide } from "@/hooks/useWide";
import { hasWords, t } from "@/i18n";
import type { HelpOf } from "./help-of";
import { AskCodiq } from "./ask-codiq";
import { HelpText } from "./help-text";

type Props = { of: HelpOf; onClose: () => void };

/** ق-499: a screen's explanation, beside its page or as a sheet from the foot of a phone. */
export function HelpPanel({ of, onClose }: Props) {
  // An address that opens no screen is explained by the home it offers to go back to.
  const known = hasWords(`guide.${of.id}.1`) ? of : { ...of, id: "home", page: t("menu.home") };
  const Look = useWide() ? Beside : FromTheFoot;
  return (
    <Look title={t("guide.title", { page: known.page })} onClose={onClose}>
      <HelpText key={known.id} id={known.id} />
      <AskCodiq of={known} />
    </Look>
  );
}

type LookProps = { title: string; onClose: () => void; children: React.ReactNode };
const TITLE = "text-xl font-bold text-codiq-text";

function Beside({ title, onClose, children }: LookProps) {
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus(), []);
  return (
    <Card
      as="aside"
      aria-label={title}
      data-testid="help-panel"
      className="sticky top-4 max-h-[90vh] shrink-0 overflow-y-auto"
      style={{ width: 340, marginInlineEnd: 24 }}
      onKeyDown={(event: React.KeyboardEvent) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 ref={head} tabIndex={-1} className={`${TITLE} outline-none`}>
          {title}
        </h2>
        <IconButton icon={X} label={t("guide.close")} onClick={onClose} data-testid="help-close" />
      </div>
      {children}
    </Card>
  );
}

function FromTheFoot({ title, onClose, children }: LookProps) {
  return (
    <Sheet open onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        data-testid="help-panel"
        className="max-h-[85vh] gap-0 overflow-y-auto rounded-t-[26px] bg-codiq-surface p-5"
      >
        <SheetTitle className={`mb-4 pe-10 ${TITLE}`}>{title}</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}
