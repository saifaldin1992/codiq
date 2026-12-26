/** «أعلى» and «أسفل» of one row in a list the owner arranges. */
import { ArrowDown, ArrowUp } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { t } from "@/i18n";

export function OrderArrows(props: {
  at: number;
  of: number;
  busy?: boolean;
  onMove: (by: number) => void;
}) {
  return (
    <>
      <IconButton
        icon={ArrowUp}
        label={t("marketContent.up")}
        disabled={props.busy || props.at === 0}
        onClick={() => props.onMove(-1)}
      />
      <IconButton
        icon={ArrowDown}
        label={t("marketContent.down")}
        disabled={props.busy || props.at === props.of - 1}
        onClick={() => props.onMove(1)}
      />
    </>
  );
}
