/** «البحث بالصورة»: the camera or a picture, from the search box or the page itself. */
import { t } from "@/i18n";
import { useRef } from "react";
import { Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PhotoPickerButton({
  onPick,
  className,
  testId = "market-photo-search",
}: {
  onPick: (file: File) => void;
  className?: string;
  testId?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        type="button"
        onClick={() => input.current?.click()}
        aria-label={t("market.searchByPhoto")}
        className={cn("text-codiq-accent", className)}
        data-testid={testId}
      >
        <Camera className="h-5 w-5" />
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
        data-testid={`${testId}-file`}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPick(file);
        }}
      />
    </>
  );
}
