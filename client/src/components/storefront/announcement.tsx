import { useState } from "react";
import { MotionButton } from "./motion-button";

/**
 * ق-199: the merchant's one sentence, above everything, moving — with a pause (WCAG 2.2.2), and
 * still when motion is reduced (the CSS handles that).
 */
export function AnnouncementStrip({ text }: { text: string }) {
  const [playing, setPlaying] = useState(true);
  return (
    <div
      data-testid="storefront-announcement"
      className="bg-[var(--storefront-accent-strong)] text-codiq-on-fill"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-1.5 text-[13px] font-semibold sm:px-6">
        <div className="cq-marquee min-w-0 flex-1" data-cq-playing={playing ? "true" : "false"}>
          <div className="cq-marquee__track">
            {[0, 1].map((half) => (
              <div key={half} data-copy={half || undefined}>
                {Array.from({ length: 4 }, (_, index) => {
                  const copy = half + index > 0;
                  return (
                    <span
                      key={index}
                      className={copy ? "whitespace-nowrap px-6" : "px-6"}
                      data-copy={copy || undefined}
                      aria-hidden={copy || undefined}
                    >
                      {text}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <MotionButton
          variant="ghost"
          playing={playing}
          onPress={() => setPlaying((current) => !current)}
        />
      </div>
    </div>
  );
}
