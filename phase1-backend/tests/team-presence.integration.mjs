/**
 * Ideas study ل-3 — «المتّصل الآن» on the store's team list (ق-297):
 *
 *   1. a member with a live session seen in the last five minutes is online; one who never
 *      signed in is not;
 *   2. a session last seen longer ago, or a revoked one, makes nobody online — the list still
 *      says when he was last seen;
 *   3. the list is the owner's and the manager's alone: an employee is refused.
 *
 * Run: pnpm team-presence:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { hireOrderStaff } from "./helpers/order-staff.mjs";

const testId = `tpres-${Date.now()}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "team-presence-test-secret-only-not-for-production"
);

try {
  const { slug, token } = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    password: "TeamPresencePass!2026",
  });
  const team = `/merchant/stores/${slug}/team`;
  const staffToken = await hireOrderStaff(request, base, { slug, token, testId });
  const absent = await request(team, {
    method: "POST",
    token,
    body: {
      email: `${testId}.absent@codiq.test`,
      displayName: "موظف لم يدخل",
      temporaryPassword: `${testId}-absent-temp-pass`,
      roleCode: "store_staff",
    },
  });
  assert.equal(absent.status, 201, JSON.stringify(absent.payload));

  const roster = async () => {
    const listed = await request(team, { token });
    assert.equal(listed.status, 200, JSON.stringify(listed.payload));
    const byEmail = (email) => listed.payload.team.find((m) => m.staff.email === email);
    return {
      present: byEmail(`${testId}.staff@codiq.test`),
      absent: byEmail(`${testId}.absent@codiq.test`),
    };
  };

  // 1. signed in a moment ago → online; never signed in → not, and no last-seen time.
  let seen = await roster();
  assert.equal(seen.present.online, true, "the employee who just signed in is online");
  assert.ok(seen.present.lastSeenAt, "and the list says when he was last seen");
  assert.equal(seen.absent.online, false, "the one who never signed in is not");
  assert.equal(seen.absent.lastSeenAt, null);

  // 3. the employee cannot read the list at all (asked while his session is live).
  const refused = await request(team, { token: staffToken });
  assert.equal(refused.status, 403, "only the owner and the manager see who is online");

  // 2. last seen ten minutes ago → no longer online, but the time is still there.
  const membershipId = seen.present.id;
  const tenMinutesAgo = new Date(Date.now() - 10 * 60_000);
  await prisma.staffSession.updateMany({
    where: { membershipId },
    data: { lastSeenAt: tenMinutesAgo },
  });
  seen = await roster();
  assert.equal(seen.present.online, false, "a session idle ten minutes is not «online»");
  assert.equal(new Date(seen.present.lastSeenAt).valueOf(), tenMinutesAgo.valueOf());

  // A revoked session counts for nothing, however fresh.
  await prisma.staffSession.updateMany({
    where: { membershipId },
    data: { lastSeenAt: new Date(), revokedAt: new Date() },
  });
  seen = await roster();
  assert.equal(seen.present.online, false, "a signed-out session is not «online»");

  console.log("team presence: online flag, idle and revoked sessions, the wall — passed");
} finally {
  server.close();
  await prisma.$disconnect();
}
