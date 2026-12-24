/**
 * codiq menus pass A — «إعدادات المنصة»: one settings home hosting what exists
 * today, the merchant self-registration policy over the live endpoints first.
 * What is not built is on «شنو الجاي» (ق-407), never here.
 */
import { RegistrationPolicy } from "@/components/RegistrationPolicy";
import { PlatformLogoSection } from "@/components/PlatformLogoSection";
import { EmailComplaintsSection } from "@/components/EmailComplaintsSection";
import { UndeliveredMailSection } from "@/components/UndeliveredMailSection";
import { useCallback, useEffect, useState } from "react";
import { UserCheck } from "lucide-react";
import { dashboardApi as api } from "@/lib/dashboard-api";
import { Notice } from "@/components/ui/notice";
import { LoadingLine } from "@/components/ui/loading-line";
import { SectionLabel } from "@/components/ui/section-label";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

function RegistrationPolicySection({ navigate }: { navigate: (path: string) => void }) {
  const [mode, setMode] = useState<"auto" | "manual" | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await api<{ mode: "auto" | "manual" }>("/api/platform/settings/registration");
      setMode(result.mode);
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function switchMode(next: "auto" | "manual") {
    setBusy(true);
    try {
      await api("/api/platform/settings/registration", {
        method: "PUT",
        body: JSON.stringify({ mode: next }),
      });
      setMode(next);
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card look="xl">
      <SectionLabel icon={UserCheck} className="mb-2">سياسة التسجيل الذاتي للتجار</SectionLabel>
      <Notice tone="danger" className="mb-3">
          {failure}
        </Notice>
      {mode === null && !failure ? (
        <LoadingLine />
      ) : null}
      {mode ? (
        <RegistrationPolicy mode={mode} busy={busy} onPick={(next) => void switchMode(next)} />
      ) : null}
      <Button
        variant="text"
        type="button"
        onClick={() => navigate("/platform/dashboard/merchants/registration-requests")}
        className="mt-4 underline-offset-4"
      >
        فتح طابور طلبات التسجيل ←
      </Button>
    </Card>
  );
}

export function PlatformSettingsPanel({ navigate }: { navigate: (path: string) => void }) {
  return (
    <div className="max-w-[860px] space-y-4">
      <RegistrationPolicySection navigate={navigate} />
      <PlatformLogoSection />
      <UndeliveredMailSection />
      <EmailComplaintsSection />
    </div>
  );
}
