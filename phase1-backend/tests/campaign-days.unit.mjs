/**
 * ق-347 — a campaign's days are Baghdad calendar days, so the days its owner may name are the
 * Baghdad days it covers. A campaign from 00:00 on 11 February to 00:00 on 14 February (Baghdad)
 * covers the 11th, 12th and 13th: the 10th is before it (it used to pass — 00:00 Baghdad is 21:00
 * UTC the day before) and the 14th after it.
 */
import assert from "node:assert/strict";

const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const testDatabaseUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = testDatabaseUrl;
process.env.CODIQ_POSTGRES_URL = testDatabaseUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { replaceCampaignDays } = await import("../src/modules/market-campaigns/campaigns/owner.ts");

const year = new Date().getUTCFullYear() + 1;
const slug = `days-${Date.now().toString(36)}`;
const campaign = await prisma.marketCampaign.create({
  data: {
    slug,
    title: "حملة اختبار الأيّام",
    startsAt: new Date(`${year}-02-11T00:00:00+03:00`),
    endsAt: new Date(`${year}-02-14T00:00:00+03:00`),
  },
});
const code = async (day) => {
  try {
    await replaceCampaignDays(campaign.id, [{ day, title: "يوم" }]);
    return "accepted";
  } catch (error) {
    return error.code;
  }
};
try {
  assert.equal(await code(`${year}-02-10`), "CAMPAIGN_DAY_OUTSIDE", "the day before it starts");
  assert.equal(await code(`${year}-02-11`), "accepted", "its first Baghdad day");
  assert.equal(await code(`${year}-02-13`), "accepted", "its last Baghdad day");
  assert.equal(await code(`${year}-02-14`), "CAMPAIGN_DAY_OUTSIDE", "the day it has ended");
  console.log(JSON.stringify({ suite: "campaign-days", ok: true }));
} finally {
  await prisma.marketCampaignDay.deleteMany({ where: { campaignId: campaign.id } });
  await prisma.marketCampaign.delete({ where: { id: campaign.id } });
  await prisma.$disconnect();
}
