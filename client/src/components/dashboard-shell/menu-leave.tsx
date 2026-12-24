/** The last row of a dashboard's menu: day or night, and the way out. */
import { LogOut } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

export function MenuLeave({ onLogout, className }: { onLogout: () => void; className: string }) {
  return (
    <div className={`flex gap-2 ${className}`}>
      <ThemeToggle />
      <Button variant="outline" size="xs" type="button" onClick={onLogout} className="flex-1">
        <LogOut className="h-4 w-4" />
        {t("shell.signOut.full")}
      </Button>
    </div>
  );
}
