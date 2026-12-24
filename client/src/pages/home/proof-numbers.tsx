/**
 * The home page's four numbers, each the length of the list it speaks of (ق-456) and none of them
 * typed: the governorates, the states of an order, the permissions a merchant can give (running
 * the team is never given, ع-3) and the commission of the published plans. The words agree
 * with today's lengths by hand: 19 and 16 take مفرد منصوب («محافظةً»، «صلاحيةً») and 8 takes جمع
 * قلة («حالات»).
 */
import { PERMISSION_LABELS } from "@/config/store-permission-labels";
import { arHomeNumbers as words } from "@/i18n/ar-home-numbers";
import { GOVERNORATE_KEYS } from "@shared/geo/governorates";
import { ORDER_STATUSES } from "@shared/orders/transitions";
import { PERCENT_SIGN } from "./content";
import { StatCounter } from "./showcase";

const PERMISSIONS = Object.keys(PERMISSION_LABELS).filter((code) => code !== "team.manage");

export function ProofNumbers(props: { lowestCommission: number | null; sameForAll: boolean }) {
  const { lowestCommission, sameForAll } = props;
  const whole = lowestCommission === null || Number.isInteger(lowestCommission);
  return (
    <div className="mt-9 grid grid-cols-2 gap-x-6 gap-y-8">
      <StatCounter delay={0} value={GOVERNORATE_KEYS.length} label={words.governorates} />
      <StatCounter delay={90} value={ORDER_STATUSES.length} label={words.statuses} />
      <StatCounter delay={180} value={PERMISSIONS.length} label={words.permissions} />
      <StatCounter
        delay={270}
        value={lowestCommission}
        suffix={PERCENT_SIGN}
        decimals={whole ? 0 : 1}
        label={sameForAll ? words.commission : words.lowestCommission}
      />
    </div>
  );
}
