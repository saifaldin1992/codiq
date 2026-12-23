/** ق-417 — the current password, asked before the second factor starts to be switched on. */
import { useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { say } from "@/lib/protection";

export function TotpStartForm(props: {
  id: string;
  busy: boolean;
  start: (password: string) => Promise<void>;
}) {
  const { id, busy, start } = props;
  const [password, setPassword] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void start(password);
  };
  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="space-y-1.5">
        <label
          htmlFor={`${id}-start-password`}
          className="text-sm font-semibold text-codiq-text-secondary"
        >
          {say("password")}
        </label>
        <PasswordInput
          id={`${id}-start-password`}
          data-testid={`${id}-start-password`}
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </div>
      <Button
        type="submit"
        disabled={busy || password.length === 0}
        data-testid={`${id}-begin`}
        className="w-full py-6 text-base font-bold sm:w-auto sm:px-10"
      >
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : say("totpStart")}
      </Button>
    </form>
  );
}
