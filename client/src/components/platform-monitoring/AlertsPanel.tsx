/** ق-529 — «تنبيهاتي»: which mails the owner wants, where they go, and what he was told. */
import "@/i18n/for-platform-monitoring"; // first: its words
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { Switch } from "@/components/ui/switch";
import { useAct } from "@/hooks/useAct";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { dashboardApi } from "@/lib/dashboard-api";
import { dayTime } from "@/lib/locale";
import { Columns, HowItWorks, Part, Row, Rows } from "./pieces";

const ADDRESS = "/api/platform/monitoring/alerts";
const ALWAYS = ["down", "device"] as const;
const SWITCHES = ["faults", "copy", "mail", "tries", "back"] as const;
type Kind = (typeof SWITCHES)[number];

type AlertsView = {
  email: string;
  on: Record<Kind, boolean>;
  log: { id: string; kind: string; openedAt: string; closedAt: string | null }[];
};

function Mail(props: {
  kind: Kind | (typeof ALWAYS)[number];
  on: boolean;
  change?: (on: boolean) => void;
}) {
  const id = `alert-${props.kind}`;
  const hint = t(`monitor.alert.${props.kind}.hint`);
  return (
    <Row
      title={
        <label htmlFor={id} className={props.change ? "cursor-pointer" : undefined}>
          {t(`monitor.alert.${props.kind}`)}
        </label>
      }
      lines={[props.change ? hint : t("monitor.always", { hint })]}
      end={
        <Switch
          id={id}
          checked={props.on}
          disabled={!props.change}
          onCheckedChange={props.change}
          data-testid={id}
        />
      }
    />
  );
}

function Switches({ alerts, show }: { alerts: AlertsView; show: (view: AlertsView) => void }) {
  const [failure, setFailure] = useState<string | null>(null);
  const { act } = useAct(setFailure);
  const set = (kind: Kind, on: boolean) =>
    act(async () => {
      setFailure(null);
      const body = JSON.stringify({ kind, on });
      show((await dashboardApi<{ alerts: AlertsView }>(ADDRESS, { method: "PUT", body })).alerts);
    });
  return (
    <Part title={t("monitor.mailMe")} testId="alert-switches">
      <Notice tone="danger" className="mb-3">
        {failure}
      </Notice>
      <Rows>
        {ALWAYS.map((kind) => (
          <Mail key={kind} kind={kind} on />
        ))}
        {SWITCHES.map((kind) => (
          <Mail key={kind} kind={kind} on={alerts.on[kind]} change={(on) => void set(kind, on)} />
        ))}
      </Rows>
    </Part>
  );
}

function Where({ email }: { email: string }) {
  const [failure, setFailure] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const { busy, act } = useAct(setFailure);
  const test = async () => {
    setSent(false);
    setFailure(null);
    setSent(await act(() => dashboardApi(`${ADDRESS}/test`, { method: "POST" })));
  };
  return (
    <Part title={t("monitor.mailTo")}>
      <Rows>
        <Row title={<bdi dir="ltr">{email}</bdi>} lines={[t("monitor.mailToHint")]} />
      </Rows>
      <div className="mt-4 space-y-3">
        <Notice tone="danger">{failure}</Notice>
        <Notice tone="success">{sent ? t("monitor.testSent") : null}</Notice>
        <Button
          variant="outline"
          className="w-full"
          disabled={busy}
          onClick={() => void test()}
          data-testid="alert-test"
        >
          {t("monitor.test")}
        </Button>
      </div>
    </Part>
  );
}

/** A sign-in has no end: it is for him to know. */
function State({ kind, closedAt }: AlertsView["log"][number]) {
  if (kind === "new_device") return <Badge tone="accent">{t("monitor.log.news")}</Badge>;
  if (closedAt) return <Badge tone="success">{t("monitor.finished")}</Badge>;
  return <Badge tone="danger">{t("monitor.log.open")}</Badge>;
}

const Told = ({ log }: Pick<AlertsView, "log">) => (
  <Part title={t("monitor.log")} testId="alert-log">
    {log.length ? (
      <Rows>
        {log.map((one) => (
          <Row
            key={one.id}
            title={t(`monitor.log.${one.kind}` as MessageKey)}
            lines={[dayTime(one.openedAt)]}
            end={<State {...one} />}
          />
        ))}
      </Rows>
    ) : (
      <p className="text-sm text-codiq-text-muted">{t("monitor.logNone")}</p>
    )}
  </Part>
);

export function AlertsPanel() {
  const read = usePanelRead<AlertsView>(ADDRESS, "alerts");
  if (read.unread) return <NotRead why={read.unread} onRetry={() => void read.reload()} />;
  if (!read.view) return <LoadingLine />;
  return (
    <Columns
      main={<Switches alerts={read.view} show={read.setView} />}
      side={
        <>
          <Where email={read.view.email} />
          <Told log={read.view.log} />
          <HowItWorks lines={["monitor.alerts.how.1", "monitor.alerts.how.2"]} />
        </>
      }
    />
  );
}
