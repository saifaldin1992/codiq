/** The two doors to «رسائلي»: the header's, with what is unread, and «راسل المتجر» by a store. */
import { t } from "@/i18n";
import { useEffect, useState } from "react";
import { MessagesSquare } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { LOCALE } from "@/lib/locale";
import { useWhileSeen } from "@/lib/while-seen";
import { Failure } from "../../messaging/MessageThread";
import type { InboxPayload, ThreadPayload } from "../../messaging/types";
import { accountCall, shopperOrSignIn } from "../market-shopper";

/** «راسل المتجر»: opens the one conversation with this store (or the existing one). */
export function MessageStoreButton({
  storeSlug,
  orderId,
  compact = false,
}: {
  storeSlug: string;
  orderId?: string;
  compact?: boolean;
}) {
  const [, navigate] = useLocation();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const open = async () => {
    setBusy(true);
    if (!(await shopperOrSignIn(navigate))) return setBusy(false);
    void accountCall<ThreadPayload>("/api/market/messages", {
      method: "POST",
      body: JSON.stringify({ storeSlug, ...(orderId ? { orderId } : {}) }),
    })
      .then((page) => navigate(`/messages/${page.conversation.id}`))
      .catch((error: Error) => setFailure(error.message))
      .finally(() => setBusy(false));
  };
  return (
    <div className={compact ? "max-w-56 space-y-1" : "space-y-2"}>
      <Button
        variant="outline"
        size={compact ? "xs" : "default"}
        type="button"
        disabled={busy}
        onClick={open}
        className={compact ? "" : "w-full"}
        data-testid="market-message-store"
      >
        <MessagesSquare className="h-4 w-4" /> {t("market.messageStore")}
      </Button>
      <Failure text={failure} />
    </div>
  );
}

/** The header's envelope: unread conversations at a glance. */
export function MessagesLink() {
  const [unread, setUnread] = useState(0);
  const [location] = useLocation();
  const count = (background: boolean) =>
    accountCall<InboxPayload>("/api/market/messages?limit=1", { background })
      .then((page) => setUnread(page.unreadCount))
      .catch(() => undefined);
  useEffect(() => {
    void count(false);
  }, [location]);
  useWhileSeen(60_000, () => count(true));
  return (
    <Link
      href="/messages"
      aria-label={unread ? t("market.messages.unread", { count: unread }) : t("market.messages")}
      className="relative rounded-full p-1.5 text-codiq-text-secondary"
      data-testid="market-messages-link"
    >
      <MessagesSquare className="h-5 w-5" />
      {unread ? (
        <span
          className="absolute -left-1 -top-0.5 min-w-4 rounded-full bg-codiq-danger px-1 text-center text-[9px] font-black leading-4 text-codiq-surface"
          data-testid="market-messages-badge"
        >
          {unread > 99 ? "99+" : unread.toLocaleString(LOCALE)}
        </span>
      ) : null}
    </Link>
  );
}
