/** What moves by itself in a store stops at this button's press, and moves again at the next. */
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

export function MotionButton(props: {
  playing: boolean;
  onPress: () => void;
  variant: "ghost" | "outline";
}) {
  const { playing } = props;
  const Icon = playing ? Pause : Play;
  return (
    <Button
      variant={props.variant}
      size="icon-xs"
      type="button"
      aria-pressed={!playing}
      aria-label={t(playing ? "storefront.motion.pause" : "storefront.motion.play")}
      onClick={props.onPress}
    >
      <Icon className="h-3.5 w-3.5" />
    </Button>
  );
}
