/** ق-334 — the pieces of «نطاقك الخاصّ»: the form, the two records, the state line. */
import { useState } from "react";
import { Copy } from "lucide-react";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copyAndNotify } from "@/lib/notify";

export type DomainRecord = { type: string; name: string; value: string };
export type Domain = {
  id: string;
  hostname: string;
  status: "pending_dns" | "pending_tls" | "active" | "failed";
  lastProblem: string | null;
  lastCheckedAt: string | null;
  /** Since when one of a working domain's records is missing. */
  failingSince: string | null;
};

export function ConnectForm({ connect }: { connect: (hostname: string) => Promise<boolean> }) {
  const [hostname, setHostname] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    if (await connect(hostname)) setHostname("");
    setBusy(false);
  }
  return (
    <form className="space-y-2" onSubmit={(event) => void submit(event)}>
      <label className="block text-sm font-bold text-codiq-text" htmlFor="domain-hostname">
        {t("domains.hostname")}
      </label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="domain-hostname"
          dir="ltr"
          className="max-w-xs"
          placeholder="shop.example.com"
          value={hostname}
          onChange={(event) => setHostname(event.target.value)}
          required
        />
        <Button type="submit" disabled={busy || !hostname.trim()}>
          {t("domains.connect")}
        </Button>
      </div>
      <p className="text-xs text-codiq-text-muted">{t("domains.subdomainHint")}</p>
    </form>
  );
}

export function RecordsTable({ records }: { records: DomainRecord[] }) {
  return (
    <div className="space-y-2" data-testid="domain-records">
      <p className="text-sm font-bold text-codiq-text">{t("domains.records")}</p>
      <ul className="space-y-2">
        {records.map((record) => (
          <li
            key={record.type}
            className="flex flex-wrap items-center gap-3 rounded-xl bg-codiq-surface-sunken p-3"
          >
            <span className="font-bold text-codiq-text">{record.type}</span>
            <code dir="ltr" className="break-all text-xs text-codiq-text">
              {t("domains.name")}: {record.name}
            </code>
            <code dir="ltr" className="break-all text-xs text-codiq-text">
              {t("domains.value")}: {record.value}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void copyAndNotify(record.value, t("domains.copied"))}
            >
              <Copy className="h-4 w-4" /> {t("domains.copy")}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const TONE: Record<Domain["status"], string> = {
  pending_dns: "text-codiq-warning",
  pending_tls: "text-codiq-warning",
  active: "text-codiq-success",
  failed: "text-codiq-danger",
};

export function DomainState({ domain }: { domain: Domain }) {
  return (
    <div className="space-y-1">
      <p dir="ltr" className="text-start text-lg font-black text-codiq-text">
        {domain.hostname}
      </p>
      <p className={`text-sm font-bold ${TONE[domain.status]}`} data-testid="domain-status">
        {t(`domains.status.${domain.status}` as MessageKey)}
      </p>
      {domain.status === "active" ? (
        <p className="text-sm text-codiq-text-secondary">
          {t("domains.live", { hostname: domain.hostname })} {t("domains.keep")}
        </p>
      ) : null}
      {domain.lastProblem && (domain.status !== "active" || domain.failingSince) ? (
        <p className="text-sm text-codiq-text-secondary" data-testid="domain-problem">
          {domain.lastProblem}
        </p>
      ) : null}
    </div>
  );
}
