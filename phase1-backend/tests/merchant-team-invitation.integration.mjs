/**
 * codiq phase 32 (ق-282) — the owner INVITES a person who already works on the platform to his
 * merchant team (owner's decision أ: a mail, answered within seven days).
 *
 *   1. CONSENT FIRST: the address alone is refused; confirmed, it becomes an invitation — off,
 *      seatless, mailed — and neither the owner nor any code can switch it on (CHECK);
 *   2. HE ANSWERS AT THE DOOR, after his own password: asked once, his own store work unblocked;
 *      «accept» seats him (and signs him in), «decline» removes it and leaves his identity alone;
 *   3. A WEEK, THEN IT LAPSES: 410 at the door, «expired» on the owner's list; inviting again
 *      renews it and mails him again;
 *   4. Someone already on the team cannot be invited again.
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `minv-${Date.now()}`;
const suffix = String(Date.now()).slice(-8);
const { server, request, prisma } = await startTestApi(
  "merchant-invitation-test-secret-only-not-for-production"
);
const password = "InvitePass123!Strong";
const provisional = "Provision123!";

const makeMerchant = (tag, phonePrefix) =>
  merchantWithOneStore(request, prisma, {
    testId,
    tag,
    phone: `${phonePrefix}${suffix}`,
    password,
  });

const door = (storeSlug, email, body = {}) =>
  request(`/auth/staff/stores/${storeSlug}/login`, {
    method: "POST",
    body: { email, password: provisional, ...body },
  });

try {
  const owner = await makeMerchant("own", "+96477");
  const other = await makeMerchant("oth", "+96478");
  const ownerStore = owner.slug;
  const theirStore = other.slug;
  // Two people who already work at the other merchant's store.
  const hire = async (tag) => {
    const email = `${testId}.${tag}@codiq.test`;
    const hired = await request(`/merchant/stores/${theirStore}/team`, {
      method: "POST",
      token: other.token,
      body: {
        email,
        displayName: `موظّف ${tag}`,
        temporaryPassword: provisional,
        roleCode: "store_staff",
      },
    });
    assert.equal(hired.status, 201, JSON.stringify(hired.payload));
    return email;
  };
  const sara = await hire("sara");
  const omar = await hire("omar");
  const invite = (email, roleCode, extra = {}) =>
    request("/merchant/team", {
      method: "POST",
      token: owner.token,
      body: { email, roleCode, ...extra },
    });

  // ── 1. consent first ──────────────────────────────────────────────────────
  const bare = await invite(sara, "manager");
  assert.equal(bare.status, 409);
  assert.equal(bare.payload.error.code, "STAFF_EMAIL_ALREADY_REGISTERED");
  const withPassword = await invite(sara, "manager", {
    inviteExisting: true,
    temporaryPassword: "Hijack123!Strong",
  });
  assert.equal(withPassword.status, 400, "an invitation never carries a password");
  const invited = await invite(sara, "manager", { inviteExisting: true });
  assert.equal(invited.status, 201, JSON.stringify(invited.payload));
  const member = invited.payload.member;
  assert.equal(member.isActive, false, "an invitation is off");
  assert.equal(member.invitationPending, true);
  assert.equal(member.invitationExpired, false);
  const mails = () =>
    prisma.notificationOutbox.findMany({
      where: { eventType: "merchant_team.invited", recipient: sara },
      select: { payload: true },
    });
  const [mail] = await mails();
  assert.ok(mail, "he is told — in the same transaction");
  assert.equal(mail.payload.loginPath, `/staff/login?store=${encodeURIComponent(ownerStore)}`);
  assert.equal(mail.payload.days, 7);
  const forced = await request(`/merchant/team/${member.id}`, {
    method: "PATCH",
    token: owner.token,
    body: { isActive: true },
  });
  assert.equal(forced.status, 409, "the owner cannot accept on his behalf");
  assert.equal(forced.payload.error.code, "MERCHANT_INVITATION_PENDING");
  await assert.rejects(
    prisma.$executeRaw`UPDATE merchant_memberships SET is_active = true WHERE id = ${member.id}::uuid`,
    /merchant_memberships_invitation_inactive/,
    "nor can any code"
  );

  // ── 2. he answers at the door ─────────────────────────────────────────────
  const asked = await door(ownerStore, sara);
  assert.equal(asked.status, 409);
  assert.equal(asked.payload.error.code, "STAFF_INVITATION_PENDING");
  assert.equal(asked.payload.error.invitation.storeName, "تاجر own");
  const stranger = await request(`/auth/staff/stores/${ownerStore}/login`, {
    method: "POST",
    body: { email: sara, password: "NotHerPassword1!", invitation: "accept" },
  });
  assert.equal(stranger.status, 401, "no answer without his own password");
  const ownWork = await door(theirStore, sara);
  assert.equal(ownWork.status, 200, "the invitation does not block his own store");

  // ── 3. a week, then it lapses; inviting again renews it ───────────────────
  await prisma.$executeRaw`
    UPDATE merchant_memberships SET invited_at = now() - interval '8 days' WHERE id = ${member.id}::uuid`;
  const late = await door(ownerStore, sara, { invitation: "accept" });
  assert.equal(late.status, 410, "a lapsed invitation cannot be accepted");
  assert.equal(late.payload.error.code, "MERCHANT_INVITATION_EXPIRED");
  const listed = await request("/merchant/team", { token: owner.token });
  assert.equal(listed.payload.members.find((m) => m.id === member.id).invitationExpired, true);
  const renewed = await invite(sara, "manager", { inviteExisting: true });
  assert.equal(renewed.status, 201, JSON.stringify(renewed.payload));
  assert.equal(renewed.payload.member.id, member.id, "the same invitation, renewed");
  assert.equal(renewed.payload.member.invitationExpired, false);
  assert.equal((await mails()).length, 2, "and he is mailed again");

  const accepted = await door(ownerStore, sara, { invitation: "accept" });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.payload));
  assert.ok(accepted.payload.accessToken, "accepting signs him in");
  const seated = await prisma.merchantMembership.findUniqueOrThrow({
    where: { id: member.id },
    select: { isActive: true, invitedAt: true },
  });
  assert.deepEqual(seated, { isActive: true, invitedAt: null });
  const again = await door(ownerStore, sara);
  assert.equal(again.status, 200, "from now on, a plain sign-in");

  // ── 4. no second invitation to a member ───────────────────────────────────
  const twice = await invite(sara, "accountant", { inviteExisting: true });
  assert.equal(twice.status, 409);
  assert.equal(twice.payload.error.code, "MERCHANT_MEMBER_EXISTS");

  // ── «decline» removes it and nothing else ─────────────────────────────────
  const omarInvited = await invite(omar, "accountant", { inviteExisting: true });
  assert.equal(omarInvited.status, 201);
  const declined = await door(ownerStore, omar, { invitation: "decline" });
  assert.equal(declined.status, 200, JSON.stringify(declined.payload));
  assert.equal(declined.payload.declined, true);
  assert.equal(declined.payload.accessToken, undefined, "nobody is signed in");
  const after = await request("/merchant/team", { token: owner.token });
  assert.ok(!after.payload.members.some((m) => m.email === omar), "gone from the owner's list");
  const events = await prisma.merchantTeamEvent.findMany({
    where: { membershipId: { in: [member.id, omarInvited.payload.member.id] } },
    orderBy: { createdAt: "asc" },
    select: { action: true },
  });
  assert.deepEqual(
    events.map((e) => e.action),
    ["invited", "invited", "invitation_accepted", "invited", "invitation_declined"]
  );
  const stillWorks = await door(theirStore, omar);
  assert.equal(stillWorks.status, 200, "declining leaves his identity and his own job alone");

  console.log(JSON.stringify({ suite: "merchant-team-invitation", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
