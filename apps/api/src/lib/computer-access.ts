import type { RequestHandler } from "express";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { userCredentials, volOrganizations, volOrgMembers, volVolunteers } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";

/** Anyone can register with a password or join as a volunteer, and the desktop is one shared machine with a shell. So those accounts may only use it as administrator or coordinator of a verified organisation. */
export async function hasComputerAccess(userId: string) {
  const db = getDb();
  const [staff] = await db.select({ id: volOrgMembers.id }).from(volOrgMembers).innerJoin(volOrganizations, eq(volOrganizations.id, volOrgMembers.orgId))
    .where(and(eq(volOrgMembers.userId, userId), inArray(volOrgMembers.role, ["admin", "coordinator"]), eq(volOrganizations.verification, "verified"))).limit(1);
  if (staff) return true;
  return hasServerAccess(userId);
}
/** Script and file steps of a workflow run on the API server itself, next to its keys and database. Accounts from open sign-up never get that, whatever their role. */
export async function hasServerAccess(userId: string) {
  const db = getDb();
  const [open] = await db.select({ x: sql`1` }).from(userCredentials).where(eq(userCredentials.userId, userId)).union(db.select({ x: sql`1` }).from(volVolunteers).where(eq(volVolunteers.userId, userId))).limit(1);
  return !open;
}
export async function assertComputerAccess(userId: string) {
  if (!(await hasComputerAccess(userId))) throw new AppError({ code: "computer_not_allowed", message: "The browser and desktop are for coordinators of a verified organisation.", status: 403, retryable: false });
}
/** Skills are shared by the whole server: accounts from open sign-up may read them, not change them. */
export const serverGate: RequestHandler = (req, _res, next) => {
  if (!req.user || req.method === "GET") return next();
  hasServerAccess(req.user.id).then((ok) => next(ok ? undefined : new AppError({ code: "not_allowed", message: "This is not available for your account.", status: 403, retryable: false })), next);
};
/** Runs after optionalAuth; signed-out requests continue to requireAuth of the route. */
export const computerGate: RequestHandler = (req, _res, next) => { if (!req.user) return next(); assertComputerAccess(req.user.id).then(() => next(), next); };
