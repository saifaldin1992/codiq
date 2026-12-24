/**
 * codiq menus pass A — «إعدادات المنصة»: one settings home hosting what exists today.
 * What is not built is on «شنو الجاي» (ق-407), never here.
 */
import { PlatformLogoSection } from "@/components/PlatformLogoSection";
import { EmailComplaintsSection } from "@/components/EmailComplaintsSection";
import { UndeliveredMailSection } from "@/components/UndeliveredMailSection";
import { UserCheck } from "lucide-react";
import { SectionLabel } from "@/components/ui/section-label";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/** ق-498: the policy is changed in one place, over the queue it fills; here is the way to it. */
function RegistrationPolicySection({ navigate }: { navigate: (path: string) => void }) {
  return (
    <Card look="xl">
      <SectionLabel icon={UserCheck} className="mb-2">سياسة التسجيل الذاتي للتجار</SectionLabel>
      <Button
        variant="text"
        type="button"
        onClick={() => navigate("/platform/dashboard/merchants/registration-requests")}
        className="underline-offset-4"
      >
        فتح طلبات التسجيل ←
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
