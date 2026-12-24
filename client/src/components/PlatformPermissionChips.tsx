/** What a member of the platform's team may open, by name (ق-487). */
import { Badge } from "@/components/ui/badge";
import {
  PERMISSION_LABELS as NAMES,
  type PlatformPermissionCode as Code,
} from "@/config/platform-permission-labels";

export function PlatformPermissionChips({ codes }: { codes: string[] }) {
  return (
    <div className="mt-5 flex flex-wrap gap-1.5" data-testid="platform-staff-permission-chips">
      {codes.map((code) => (
        <Badge key={code} tone="neutral">
          {NAMES[code as Code] ?? code}
        </Badge>
      ))}
    </div>
  );
}
