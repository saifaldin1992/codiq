/** The platform's stores list («المتاجر»), newest first, searched over all of them (ق-498). */
import "@/i18n/for-platform-directories"; // first: its words
import { useState } from "react";
import { Store } from "lucide-react";
import {
  DirectoryHead,
  DirectoryRows,
  DirectorySearch,
} from "@/components/platform-directories/parts";
import {
  type DirectoryStore,
  type StoreActs,
  StoreRow,
  storeStateName,
} from "@/components/platform-directories/store-row";
import { Notice } from "@/components/ui/notice";
import { SectionLabel } from "@/components/ui/section-label";
import { useAct } from "@/hooks/useAct";
import { usePausedWords } from "@/hooks/usePausedWords";
import { t } from "@/i18n";
import { dashboardApi as api } from "@/lib/dashboard-api";
import { usePaged } from "@/messaging/usePaged";

/**
 * ق-249: stopping ONE store, with the message its shoppers and merchant read; only here is it
 * lifted.
 */
function useStoreActs(reload: () => Promise<unknown>) {
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const setStatus: StoreActs["setStatus"] = ({ slug, name }, status, message) =>
    act(async () => {
      setNotice(null);
      setFailure(null);
      const now = await api<{ status: DirectoryStore["status"] }>(
        `/api/platform/stores/${slug}/status`,
        { method: "PATCH", body: JSON.stringify({ status, message: message || null }) }
      );
      setNotice(
        status === "suspended"
          ? t("directory.storeStopped", { name })
          : t("directory.storeResumed", { name, state: storeStateName(now.status) })
      );
      await reload();
    });
  return { acts: { busy, setStatus }, failure, notice };
}

export function PlatformStoresDirectory() {
  const [typed, setTyped] = useState("");
  const words = usePausedWords(typed);
  const list = usePaged<DirectoryStore>(
    `/api/platform/stores?${new URLSearchParams({ limit: "50", q: words })}`,
    "stores"
  );
  const { acts, failure, notice } = useStoreActs(list.reload);
  return (
    <div className="max-w-[1030px] space-y-4">
      <DirectoryHead
        title={<SectionLabel icon={Store}>{t("directory.stores")}</SectionLabel>}
        onRefresh={list.reload}
      />
      <DirectorySearch
        words={typed}
        onWords={setTyped}
        hint={t("directory.findStore")}
        testId="platform-stores-search"
      />
      <Notice tone="danger">{failure}</Notice>
      <Notice tone="success" testId="platform-store-status-notice">
        {notice}
      </Notice>
      <DirectoryRows list={list} none={t("directory.noStore")} testId="platform-stores">
        {(store) => <StoreRow key={store.id} store={store} acts={acts} />}
      </DirectoryRows>
    </div>
  );
}
