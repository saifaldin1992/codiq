/**
 * ق-420 — «حذف حسابي», for a market shopper and for a store's customer: what goes and what stays,
 * his password when the account has one, and one last question. The server refuses while an order,
 * a return or a payment is still open, and its reason is shown as it is.
 */
import { useState, type FormEvent } from "react";
import { LoaderCircle, UserRoundX } from "lucide-react";
import { arDeleteAccount as words } from "@/i18n/ar-delete-account";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { PasswordInput } from "@/components/ui/password-input";

const TONES = {
  market: {
    card: "rounded-[26px] bg-codiq-surface p-4 shadow-sm",
    title: "text-codiq-text",
    muted: "text-codiq-text-muted",
  },
  store: {
    card: "rounded-[22px] bg-[var(--storefront-surface)] p-4 shadow-sm",
    title: "text-[var(--storefront-text)]",
    muted: "text-[var(--storefront-muted)]",
  },
} as const;

type Props = {
  tone: keyof typeof TONES;
  /** False for a guest, and for an account the partner app opened: they never had one. */
  hasPassword: boolean;
  erase: (password: string | undefined) => Promise<unknown>;
  onErased: () => void;
};

function useErase({ hasPassword, erase, onErased }: Props) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!(await askConfirm(words.question, { confirmLabel: words.submit, destructive: true })))
      return;
    setBusy(true);
    setFailure(null);
    try {
      await erase(hasPassword ? password : undefined);
      onErased();
    } catch (error) {
      setFailure((error instanceof Error && error.message) || words.failed);
      setBusy(false);
    }
  }
  return { password, setPassword, busy, failure, submit };
}

/** The password when there is one, why it was refused, and the two buttons. */
function DeleteForm({ onBack, ...props }: Props & { onBack: () => void }) {
  const { hasPassword } = props;
  const { password, setPassword, busy, failure, submit } = useErase(props);
  return (
    <form onSubmit={(event) => void submit(event)} className="mt-3 space-y-3" noValidate>
      {hasPassword ? (
        <div className="space-y-1.5">
          <label htmlFor="delete-account-password" className={`text-sm ${TONES[props.tone].title}`}>
            {words.password}
          </label>
          <PasswordInput
            id="delete-account-password"
            data-testid="delete-account-password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
      ) : null}
      {failure ? (
        <p
          role="alert"
          className="text-xs font-bold text-codiq-danger"
          data-testid="delete-account-failure"
        >
          {failure}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant="destructive"
          size="sm"
          disabled={busy || (hasPassword && !password)}
          data-testid="delete-account-submit"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : words.submit}
        </Button>
        <Button type="button" variant="text" size="sm" onClick={onBack}>
          {words.back}
        </Button>
      </div>
    </form>
  );
}

export function DeleteAccount(props: Props) {
  const [open, setOpen] = useState(false);
  const look = TONES[props.tone];
  return (
    <section className={look.card} data-testid="delete-account">
      <h2 className={`flex items-center gap-2 text-sm font-black ${look.title}`}>
        <UserRoundX className="h-4 w-4" /> {words.title}
      </h2>
      <p className={`mt-1 text-xs leading-6 ${look.muted}`}>
        {props.tone === "market" ? words.marketGoes : words.storeGoes} {words.stays}
      </p>
      {open ? (
        <DeleteForm {...props} onBack={() => setOpen(false)} />
      ) : (
        <Button
          type="button"
          variant="text"
          size="sm"
          className="mt-2"
          onClick={() => setOpen(true)}
          data-testid="delete-account-open"
        >
          {words.start}
        </Button>
      )}
    </section>
  );
}
