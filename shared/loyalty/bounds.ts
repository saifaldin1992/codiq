/**
 * Programme bounds: the server checks them (and the HTTP schema imports them); the
 * settings card shows them before a merchant submits (ق-364). They mirror
 * `stores_loyalty_rates_ck` in the CD-5 migration — the database is still the
 * authority; these exist so a merchant gets a message he can read instead of
 * a constraint violation.
 */
export const LOYALTY_EARN_PER_1000_MAX = 1000;
export const LOYALTY_POINT_VALUE_MIN = 1;
export const LOYALTY_POINT_VALUE_MAX = 10000;

/**
 * 19-د — THE SOLVENCY BOUND, and the reason it is 1000 and not a taste.
 *
 * The two bounds above are independent, so their PRODUCT was not bounded at
 * all: earnPer1000 = 1000 with pointValueIqd = 10000 means every 1,000 IQD of
 * goods mints points redeemable for 10,000,000 IQD — a 10,000× multiplier that
 * a merchant can set on his own store with `settings.manage` and no review.
 *
 * `earnPer1000 × pointValueIqd ≤ 1000` says: a sale may never award points
 * worth more than the sale itself. That is not a marketing opinion about how
 * generous a programme should be — it is the line past which the programme
 * prints redemption capacity out of nothing, whatever anyone intended. The
 * default rate (10 × 10 = 100) is a 10% programme and sits an order of
 * magnitude inside it, so no reachable programme design is refused.
 *
 * WHAT THIS USED NOT TO CLOSE — and LOY-1 now does. A balance used to be stored
 * in POINTS and priced at redemption time, so changing `pointValueIqd` re-priced
 * every point already earned; LOWERING it confiscated value a customer had
 * already been promised. That was raised for the owner rather than invented
 * here, and the answer is the rule below: a rate change applies to points earned
 * from that moment ON. Each lot keeps the rate it was earned at, so the only
 * direction a merchant can still move an outstanding balance is UPWARDS, by
 * being more generous on what he awards next.
 */
export const LOYALTY_MAX_AWARD_IQD_PER_1000 = 1000;
