/**
 * ق-499 — «ساعدني»: the button in the top bar, and the explanation of the screen it opens. It
 * stands beside the page where there is room for both, and over its foot on a phone. The words and
 * the panel arrive when it is first opened.
 */
import { Suspense, type ReactNode } from "react";
import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ON_BAR } from "@/components/dashboard-shell/on-bar";
import { t } from "@/i18n";
import { lazyScreen } from "@/lib/lazy-page";
import type { HelpOf } from "./help-of";

const HelpPanel = lazyScreen(() => import("./HelpPanel"), "HelpPanel");

export function HelpButton(props: { open: boolean; onToggle: () => void }) {
  return (
    <Button
      type="button"
      variant="secondary"
      size="xs"
      aria-expanded={props.open}
      data-testid="top-help"
      onClick={props.onToggle}
      className={`max-lg:border max-lg:bg-transparent ${ON_BAR}`}
    >
      <CircleHelp className="h-4 w-4" />
      {t("shell.help")}
    </Button>
  );
}

export function HelpBeside(props: {
  open: boolean;
  onClose: () => void;
  of: HelpOf;
  children: ReactNode;
}) {
  return (
    <div className="lg:flex lg:items-start">
      <div className="min-w-0 flex-1">{props.children}</div>
      {props.open ? (
        <Suspense>
          <HelpPanel of={props.of} onClose={props.onClose} />
        </Suspense>
      ) : null}
    </div>
  );
}
