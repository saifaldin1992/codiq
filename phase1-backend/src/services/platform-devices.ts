/**
 * ق-527 — the browsers the platform owner's account and his team's have signed in from. One never
 * seen on an account is mailed to that account, and a team member's to the owners as well.
 */
import crypto from "node:crypto";
import { prisma } from "../db/prisma.js";
import { mailAccountNotice } from "./account-notice.js";
import { keepAlert } from "./platform-alert-log.js";

const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

interface PlatformSignIn {
  kind: "platform_owner" | "platform_staff";
  id: string;
  /** The browser's own token, from its cookie; it is kept only as a hash. */
  token: string;
  userAgent: string | undefined;
}

/** Remembers the device on the account; true the first time. */
async function firstTime({ kind, id, token }: PlatformSignIn) {
  const account = kind === "platform_owner" ? { platformOwnerId: id } : { platformStaffId: id };
  const row = { ...account, deviceHash: hash(token) };
  const added = await prisma.platformKnownDevice.createMany({ data: [row], skipDuplicates: true });
  if (added.count > 0) return true;
  await prisma.platformKnownDevice.updateMany({ where: row, data: { lastUsedAt: new Date() } });
  return false;
}

export async function noteSignIn(signIn: PlatformSignIn) {
  if (!(await firstTime(signIn))) return;
  const device = deviceWords(signIn.userAgent);
  if (signIn.kind === "platform_owner") {
    const owner = await prisma.platformOwner.findUniqueOrThrow({ where: { id: signIn.id } });
    await keepAlert("new_device", device);
    await mailAccountNotice(owner.email, "new_device", prisma, { device });
    return;
  }
  const member = await prisma.platformStaff.findUniqueOrThrow({ where: { id: signIn.id } });
  await mailAccountNotice(member.email, "new_device", prisma, { device });
  await keepAlert("new_device", `${member.displayName}، ${device}`);
  const owners = await prisma.platformOwner.findMany({ where: { isActive: true } });
  const facts = { device, member: member.displayName, memberEmail: member.email };
  for (const { email } of owners) await mailAccountNotice(email, "team_new_device", prisma, facts);
}

/** In the order they are looked for: Edge and Opera also say «Chrome», and Chrome says «Safari». */
const BROWSERS: readonly [RegExp, string][] = [
  [/Edg/, "إيدج"],
  [/OPR\//, "أوبرا"],
  [/SamsungBrowser/, "متصفّح سامسونغ"],
  [/Firefox|FxiOS/, "فايرفوكس"],
  [/Chrome|CriOS/, "كروم"],
  [/Safari/, "سفاري"],
];
const SYSTEMS: readonly [RegExp, string][] = [
  [/iPhone/, "آيفون"],
  [/iPad/, "آيباد"],
  [/Android/, "أندرويد"],
  [/Windows/, "ويندوز"],
  [/Macintosh/, "ماك أو آيباد"],
  [/Linux/, "لينكس"],
];

/** «كروم على ويندوز», or as much of it as the browser said: client/src/lib/device-name.ts. */
export function deviceWords(userAgent = "") {
  const named = (names: readonly [RegExp, string][]) =>
    names.find(([mark]) => mark.test(userAgent))?.[1];
  return [named(BROWSERS), named(SYSTEMS)].filter(Boolean).join(" على ") || "جهاز غير معروف";
}
