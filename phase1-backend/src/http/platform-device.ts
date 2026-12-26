/**
 * ق-527 — the cookie that tells the platform's own sign-in doors a browser they have seen. It opens
 * nothing: a sign-in without it is as good, and is mailed about. Named and marked as the session's
 * cookie is (session-cookie.ts), so that no other host can write it.
 */
import crypto from "node:crypto";
import type { Request, Response } from "express";
import { readSessionClaims } from "../auth/identity.js";
import { config } from "../config.js";
import { logger } from "../logging/logger.js";
import { noteSignIn } from "../services/platform-devices.js";
import { readCookie } from "./session-cookie.js";

const COOKIE = config.cookieSecure ? "__Host-codiq_device" : "codiq_device";
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export async function rememberPlatformDevice(
  request: Request,
  response: Response,
  accessToken: string
) {
  const { identityKind: kind, subjectId: id } = readSessionClaims(accessToken);
  if (kind !== "platform_owner" && kind !== "platform_staff") return;
  const token = readCookie(request, COOKIE) ?? crypto.randomBytes(32).toString("base64url");
  response.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.cookieSecure,
    path: "/",
    maxAge: YEAR_MS,
  });
  // The password was right: what fails here must not keep him out.
  await noteSignIn({ kind, id, token, userAgent: request.header("user-agent") }).catch((err) =>
    logger.error("auth.device_not_noted", { identityKind: kind, subjectId: id, err })
  );
}
