/** ق-426 — selling codes is the platform's switch, closed until the owner opens it. */
const key = "config.digital.codes_enabled";

export const openCodes = (prisma) =>
  prisma.platformSetting.upsert({
    where: { key },
    create: { key, value: "true" },
    update: { value: "true" },
  });

export const closeCodes = (prisma) => prisma.platformSetting.deleteMany({ where: { key } });
