/**
 * ق-332 (24، D-60) — /status: the platform's state for anyone, in one read of /api/public/status.
 * It reloads every minute while open. A failed read says so plainly: during an outage the page
 * that cannot load IS the news.
 */
import "@/i18n/for-status"; // first: its words
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { formatWhen } from "@/components/pos-review-queue";
import { exchange } from "@/lib/net";

type Update = { id: string; status: string; message: string; createdAt: string };
type Incident = {
  id: string;
  title: string;
  publicMessage: string;
  status: string;
  startedAt: string;
  resolvedAt: string | null;
  updates: Update[];
};
type Window = { id: string; startsAt: string; endsAt: string; messageAr: string; live: boolean };
type Status = {
  overall: "operational" | "degraded" | "major_outage";
  components: { code: string; verdict: "operational" | "degraded" | "down" }[];
  incidents: Incident[];
  resolved: Incident[];
  maintenance: Window[];
};

const say = (key: string) => t(key as MessageKey);
const TONE = {
  operational: "bg-codiq-success-soft text-codiq-success",
  degraded: "bg-codiq-warning-soft text-codiq-text",
  major_outage: "bg-codiq-danger-soft text-codiq-danger",
  down: "bg-codiq-danger-soft text-codiq-danger",
} as const;

function useStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    // a degraded platform answers 503 with the same body; an error's own body is not a status
    exchange<Status | null>("/api/public/status", { background: true }).then(
      ({ payload }) => {
        const said = Array.isArray(payload?.components);
        setFailed(!said);
        if (said) setStatus(payload);
      },
      () => setFailed(true)
    );
  }, []);
  useEffect(() => {
    document.title = t("status.title");
    load();
    const timer = window.setInterval(load, 60_000);
    return () => window.clearInterval(timer);
  }, [load]);
  return { status, failed };
}

function IncidentCard({ incident }: { incident: Incident }) {
  return (
    <li
      className="space-y-2 rounded-xl border border-codiq-border p-4"
      data-testid="status-incident"
    >
      <p className="font-bold text-codiq-text">{incident.title}</p>
      <p className="text-sm text-codiq-text-secondary">{incident.publicMessage}</p>
      <p className="text-xs text-codiq-text-muted">
        {incident.resolvedAt
          ? `${t("status.resolvedAt")} ${formatWhen(incident.resolvedAt)}`
          : `${t("status.since")} ${formatWhen(incident.startedAt)}`}
      </p>
      <ol className="space-y-1 border-s-2 border-codiq-border ps-3 text-sm">
        {incident.updates.map((update) => (
          <li key={update.id}>
            <span className="font-bold text-codiq-text">
              {say(`status.incident.${update.status}`)}
            </span>{" "}
            <span className="text-codiq-text-secondary">{update.message}</span>{" "}
            <span className="text-xs text-codiq-text-muted">{formatWhen(update.createdAt)}</span>
          </li>
        ))}
      </ol>
    </li>
  );
}

function Section({
  title,
  empty,
  children,
}: {
  title: string;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-black text-codiq-text">{title}</h2>
      {empty ? <p className="text-sm text-codiq-text-muted">{t("status.none")}</p> : children}
    </section>
  );
}

function Maintenance({ windows }: { windows: Window[] }) {
  return (
    <ul className="space-y-2">
      {windows.map((row) => (
        <li key={row.id} className="rounded-xl border border-codiq-border p-4 text-sm">
          {row.live ? (
            <span className="me-2 rounded bg-codiq-warning-soft px-2 py-0.5 text-xs font-bold">
              {t("status.live")}
            </span>
          ) : null}
          <span className="text-codiq-text">{row.messageAr}</span>
          <p className="text-xs text-codiq-text-muted">
            {t("status.from")} {formatWhen(row.startsAt)} {t("status.to")} {formatWhen(row.endsAt)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Parts({ components }: { components: Status["components"] }) {
  return (
    <ul className="divide-y divide-codiq-border rounded-xl border border-codiq-border">
      {components.map((part) => (
        <li key={part.code} className="flex items-center justify-between p-4">
          <span className="text-codiq-text">{say(`status.component.${part.code}`)}</span>
          <span
            className={`rounded px-2 py-0.5 text-xs font-bold ${TONE[part.verdict]}`}
            data-testid={`status-${part.code}`}
          >
            {say(`status.verdict.${part.verdict}`)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function StatusPage() {
  const { status, failed } = useStatus();
  return (
    <main className="min-h-screen bg-codiq-canvas px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-8">
        <header className="space-y-2">
          <a href="/" className="text-sm font-bold text-codiq-accent">
            {t("brand.name")}
          </a>
          <h1 className="text-2xl font-black text-codiq-text">{t("status.title")}</h1>
          <p className="text-sm text-codiq-text-secondary">{t("status.intro")}</p>
        </header>
        {failed ? (
          <p role="alert" className={`rounded-xl p-4 font-bold ${TONE.major_outage}`}>
            {t("status.failed")}
          </p>
        ) : null}
        {status ? (
          <>
            <p
              className={`rounded-xl p-4 text-lg font-black ${TONE[status.overall]}`}
              data-testid="status-overall"
            >
              {say(`status.overall.${status.overall}`)}
            </p>
            <Parts components={status.components} />
            <Section title={t("status.incidents")} empty={status.incidents.length === 0}>
              <ul className="space-y-3">
                {status.incidents.map((incident) => (
                  <IncidentCard key={incident.id} incident={incident} />
                ))}
              </ul>
            </Section>
            <Section title={t("status.maintenance")} empty={status.maintenance.length === 0}>
              <Maintenance windows={status.maintenance} />
            </Section>
            <Section title={t("status.resolved")} empty={status.resolved.length === 0}>
              <ul className="space-y-3">
                {status.resolved.map((incident) => (
                  <IncidentCard key={incident.id} incident={incident} />
                ))}
              </ul>
            </Section>
          </>
        ) : null}
      </div>
    </main>
  );
}
