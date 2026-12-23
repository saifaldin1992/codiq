/** How many notifications are unread, for the bell and the inbox page. */
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { marketGet } from "./market-api";
import { useShopper } from "./market-shopper";

const unreadListeners = new Set<(count: number) => void>();

export function announceUnread(count: number) {
  unreadListeners.forEach((listener) => listener(count));
}

/** The bell's number; re-read on navigation and whenever the inbox page changes it. */
export function useUnreadCount() {
  const { shopper } = useShopper();
  const [location] = useLocation();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!shopper) {
      setCount(0);
      return;
    }
    void marketGet<{ unread: number }>("/api/market/inbox/unread")
      .then((body) => setCount(body.unread))
      .catch(() => undefined);
  }, [shopper, location]);
  useEffect(() => {
    unreadListeners.add(setCount);
    return () => {
      unreadListeners.delete(setCount);
    };
  }, []);
  return count;
}
