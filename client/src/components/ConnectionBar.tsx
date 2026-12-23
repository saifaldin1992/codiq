/**
 * G-03 — over every page: the connection dropped while this page was reading its data, and the way
 * to read it again. Trying again mounts the page afresh, so what was typed in it and not saved is
 * asked about first. Moving to another page closes the bar: that page asks for its own data.
 */
import { useEffect, useRef } from "react";
import { RotateCcw, WifiOff, X } from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { t } from "@/i18n";
import { forgetUnanswered, retryPage, useConnectionLoss } from "@/lib/connection";

/** Whether anything was typed on this page. */
function useTyped(location: string) {
  const typed = useRef(false);
  useEffect(() => {
    typed.current = false;
    const note = () => {
      typed.current = true;
    };
    document.addEventListener("input", note);
    return () => document.removeEventListener("input", note);
  }, [location]);
  return typed;
}

export function ConnectionBar() {
  const [location] = useLocation();
  const lost = useConnectionLoss();
  const typed = useTyped(location);
  useEffect(() => forgetUnanswered, [location]);
  if (!lost || TILL.test(location)) return null;
  async function again() {
    const sure = !typed.current || (await askConfirm(t("net.retryAsk"), RETRY));
    if (!sure) return;
    typed.current = false;
    retryPage();
  }
  return (
    <div
      role="alert"
      data-testid="connection-bar"
      className="fixed inset-x-3 top-3 z-[70] mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-codiq-warning-border bg-codiq-surface px-4 py-3 shadow-lg"
    >
      <WifiOff className="h-5 w-5 shrink-0 text-codiq-warning" aria-hidden />
      <p className="min-w-0 flex-1 text-sm font-semibold text-codiq-text">{lost}</p>
      <Button size="sm" data-testid="connection-retry" onClick={() => void again()}>
        <RotateCcw size={16} aria-hidden />
        {t("net.retry")}
      </Button>
      <IconButton icon={X} label={t("net.close")} onClick={forgetUnanswered} />
    </div>
  );
}

/** The till sells without a connection (ق-142) and says so in its own words. */
const TILL = /\/till\/?$/;
const RETRY = { confirmLabel: t("net.retry") };
