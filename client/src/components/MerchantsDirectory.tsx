/**
 * codiq menus pass A — the platform's merchants directory («التجار»), newest first, searched over
 * all of them (ق-498). A pending registration is decided here too; an approved merchant is stopped
 * with a reason and let back (ق-225). Financial history is append-only, so there is no delete.
 */
import "@/i18n/for-platform-directories"; // first: its words
import { useState } from "react";
import { UsersRound } from "lucide-react";
import {
  type DirectoryMerchant,
  type MerchantActs,
  MerchantRow,
} from "@/components/platform-directories/merchant-row";
import {
  DirectoryHead,
  DirectoryRows,
  DirectorySearch,
} from "@/components/platform-directories/parts";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { SectionLabel } from "@/components/ui/section-label";
import { useAct } from "@/hooks/useAct";
import { usePausedWords } from "@/hooks/usePausedWords";
import { t } from "@/i18n";
import { dashboardApi as api } from "@/lib/dashboard-api";
import { usePaged } from "@/messaging/usePaged";

/** What is done to a merchant, each said once it is done. */
function useMerchantActs(reload: () => Promise<unknown>) {
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const send = (url: string, body: unknown, said: string) =>
    act(async () => {
      setNotice(null);
      setFailure(null);
      await api(url, { method: "POST", body: JSON.stringify(body) });
      setNotice(said);
      await reload();
    });
  const acts: Omit<MerchantActs, "openSubscriptions"> = {
    busy,
    suspend: ({ id, businessName: name }, suspended, reason) =>
      send(
        `/api/platform/merchants/${id}/suspension`,
        { suspended, reason },
        t(suspended ? "directory.merchantStopped" : "directory.merchantResumed", { name })
      ),
    decide: async ({ id, businessName: name }: DirectoryMerchant, action) => {
      if (action === "reject" && !(await askFirst("registrationReject", name))) return;
      const said = action === "approve" ? "registrations.approved" : "registrations.refused";
      await send(`/api/platform/merchants/${id}/approval`, { action }, t(said, { name }));
    },
  };
  return { acts, failure, notice };
}

export function MerchantsDirectory(props: {
  navigate: (path: string) => void;
  /** The dashboard it stands in: a member of the platform's team stays inside his own (ق-171). */
  base: string;
}) {
  const [typed, setTyped] = useState("");
  const words = usePausedWords(typed);
  const list = usePaged<DirectoryMerchant>(
    `/api/platform/merchants?${new URLSearchParams({ limit: "50", q: words })}`,
    "merchants"
  );
  const { acts, failure, notice } = useMerchantActs(list.reload);
  return (
    <div className="max-w-[1030px] space-y-4">
      <DirectoryHead
        title={<SectionLabel icon={UsersRound}>{t("directory.merchants")}</SectionLabel>}
        onRefresh={list.reload}
      />
      <DirectorySearch
        words={typed}
        onWords={setTyped}
        hint={t("directory.findMerchant")}
        testId="merchants-search"
      />
      <Notice tone="danger">{failure}</Notice>
      <Notice tone="success">{notice}</Notice>
      <DirectoryRows list={list} none={t("directory.noMerchant")} testId="merchants">
        {(merchant) => (
          <MerchantRow
            key={merchant.id}
            merchant={merchant}
            acts={{
              ...acts,
              openSubscriptions: () => props.navigate(`${props.base}/subscriptions`),
            }}
          />
        )}
      </DirectoryRows>
      <p className="text-xs leading-6 text-codiq-text-muted">{t("directory.merchantsNote")}</p>
    </div>
  );
}
