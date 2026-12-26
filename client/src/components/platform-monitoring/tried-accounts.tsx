/** ق-529 — the accounts tried with a wrong password; one of his own team can be stopped. */
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChipTabs } from "@/components/ui/chip";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { dashboardApi } from "@/lib/dashboard-api";
import { dayTime } from "@/lib/locale";
import { counted } from "@/lib/when-words";
import { Part, Row, Rows } from "./pieces";
import { GROUPS, type SignInGroup, type TriedAccount } from "./sign-in-types";

/** Only for a member of his team: a merchant is stopped from the merchants' page, with a reason. */
function Member(props: { of: TriedAccount; reload: () => Promise<unknown> }) {
  const { accountId, name, isActive } = props.of;
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const set = () =>
    act(async () => {
      setFailure(null);
      const asked =
        !isActive ||
        (await askConfirm(t("monitor.stopMemberAsk", { name: name ?? "" }), {
          confirmLabel: t("monitor.stopMemberYes"),
          detail: t("monitor.stopMemberDetail"),
          destructive: true,
        }));
      if (!asked) return;
      await dashboardApi(`/api/platform/staff/team/${accountId}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !isActive }),
      });
      await props.reload();
    });
  return (
    <>
      <Notice tone="danger">{failure}</Notice>
      {isActive ? null : <Badge tone="danger">{t("monitor.memberStopped")}</Badge>}
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => void set()}
        data-testid={isActive ? "member-stop" : "member-start"}
      >
        {t(isActive ? "monitor.stopMember" : "monitor.startMember")}
      </Button>
    </>
  );
}

function Account({ of, reload }: { of: TriedAccount; reload: () => Promise<unknown> }) {
  const title = of.name
    ? t(`monitor.kind.${of.accountKind}` as MessageKey, { name: of.name })
    : t("monitor.nobody");
  const last = t("monitor.lastTry", {
    device: of.device ?? t("device.unknown"),
    at: dayTime(of.lastAt),
  });
  const address = of.email ? <bdi dir="ltr">{of.email}</bdi> : null;
  return (
    <Row
      testId="tried-account"
      title={title}
      lines={[of.name ? address : t("monitor.nobodyHint"), last]}
      end={
        <>
          <b className="text-sm text-codiq-text">{counted("monitor.tries", of.tries)}</b>
          {of.blocked ? <Badge tone="warning">{t("monitor.stopped")}</Badge> : null}
          {of.accountKind === "platform_staff" && of.name ? (
            <Member of={of} reload={reload} />
          ) : null}
        </>
      }
    />
  );
}

export function TriedAccounts(props: {
  accounts: TriedAccount[];
  who: SignInGroup;
  choose: (who: SignInGroup) => void;
  reload: () => Promise<unknown>;
}) {
  const entries = GROUPS.map((id) => ({ id, label: t(`monitor.who.${id}`) }));
  return (
    <Part title={t("monitor.wrongTries")} testId="wrong-tries">
      <div role="group" aria-label={t("monitor.whichAccounts")} className="mb-4">
        <ChipTabs entries={entries} chosen={props.who} onChoose={props.choose} testId="tries" />
      </div>
      {props.accounts.length ? (
        <Rows>
          {props.accounts.map((one) => (
            <Account key={`${one.accountKind}:${one.accountId}`} of={one} reload={props.reload} />
          ))}
        </Rows>
      ) : (
        <p className="text-sm text-codiq-text-muted">{t("monitor.triesNone")}</p>
      )}
    </Part>
  );
}
