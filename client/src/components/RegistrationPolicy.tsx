/** ق-386 — does a merchant who signs up start at once or wait for the owner? */
import { arSharedPieces as words } from "@/i18n/ar-shared-pieces";
import { Chip } from "@/components/ui/chip";

type Mode = "auto" | "manual";

export function RegistrationPolicy(props: {
  mode: Mode;
  busy: boolean;
  onPick: (mode: Mode) => void;
}) {
  const chip = (mode: Mode, words: string) => (
    <Chip
      on={props.mode === mode}
      data-testid={`registration-mode-${mode}`}
      disabled={props.busy}
      onClick={() => props.onPick(mode)}
    >
      {words}
    </Chip>
  );
  return (
    <div className="flex flex-wrap items-center gap-3">
      {chip("auto", words.policyAuto)}
      {chip("manual", words.policyManual)}
      <p className="text-xs leading-6 text-codiq-text-muted">
        {props.mode === "auto"
          ? words.policyAutoMeans
          : words.policyManualMeans}
      </p>
    </div>
  );
}
