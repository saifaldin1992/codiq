/** ق-529 — one dashboard sign-in door: a try that was wrong, or was stopped, is written down. */
import type { Request, Response } from "express";
import { HttpError } from "../auth/auth.errors.js";
import { logger } from "../logging/logger.js";
import { noteWrongSignIn, type DashboardDoor } from "../services/sign-in-tries.js";
import { asyncRoute } from "./shared.js";

const WRONG = /^INVALID_([A-Z_]+_CREDENTIALS|SECOND_FACTOR)$/;

export const signInDoor = (
  door: DashboardDoor,
  signIn: (request: Request, response: Response) => Promise<void>
) =>
  asyncRoute(async (request, response) => {
    try {
      await signIn(request, response);
    } catch (error) {
      if (error instanceof HttpError && (error.status === 429 || WRONG.test(error.code)))
        await note(request, door, error.status === 429);
      throw error;
    }
  });

async function note(request: Request, door: DashboardDoor, blocked: boolean) {
  const typed = (request.body ?? {}) as { email?: unknown; identifier?: unknown };
  const identifier = typed.identifier ?? typed.email;
  const userAgent = request.header("user-agent");
  // He is answered as before, whatever becomes of the note.
  await noteWrongSignIn({ door, identifier, userAgent, blocked }).catch((err) =>
    logger.error("auth.try_not_noted", { door, err })
  );
}
