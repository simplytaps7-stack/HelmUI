import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { volAssignments, volAttendance, volEvidence, volFeedback, volMessages, volOrganizations, volOrgMembers, volProjects, volProjectTasks, volRegistrations, volResources, volVolunteers } from "../db/schema.js";

// Sample organisation for the two demo logins. Everything here is invented and lives only in the demo organisation, which is marked "(demo)".
export const DEMO_COORDINATOR = { id: "usr_demo_coordinator", email: "demo-coordinator@volunteer.demo", name: "Demo Coordinator" };
export const DEMO_VOLUNTEER = { id: "usr_demo_volunteer", email: "demo-volunteer@volunteer.demo", name: "Demo Volunteer" };
const ORG = "vorg_demo", DAY = 86_400_000;

export async function seedDemoOrg() {
  const db = getDb(), now = Date.now();
  const at = (days: number, hour = 3) => { const d = new Date(now + days * DAY); d.setUTCHours(hour, 30, 0, 0); return d; }; // 03:30 UTC = 09:00 in Asia/Kolkata
  const [exists] = await db.select({ id: volOrganizations.id }).from(volOrganizations).where(eq(volOrganizations.id, ORG)).limit(1);
  if (exists) { // keep the open sample projects in the future
    await db.update(volProjects).set({ startsAt: sql`${volProjects.startsAt} + make_interval(days => 7 * (1 + floor(extract(epoch from now() - ${volProjects.startsAt}) / 604800))::int)`, endsAt: null }).where(and(eq(volProjects.orgId, ORG), inArray(volProjects.status, ["draft", "published"]), lt(volProjects.startsAt, new Date())));
    await db.insert(volOrgMembers).values({ id: "vmem_demo", orgId: ORG, userId: DEMO_COORDINATOR.id, role: "admin" }).onConflictDoNothing();
    return;
  }
  const org = { orgId: ORG }, coordinator = DEMO_COORDINATOR.id;
  const V = (id: string, name: string, skills: string[], interests: string[], availability: string[], extra = {}) => ({ id: `vvol_demo_${id}`, ...org, name, skills, interests, availability, location: "Bhubaneswar", ...extra });
  const T = (project: string, n: number, title: string, needed: number, status = "not_started", extra = {}) => ({ id: `vtsk_demo_${project}_${n}`, ...org, projectId: `vprj_demo_${project}`, title, needed, status, position: n, ...extra });
  const R = (project: string, v: string, status: string) => ({ id: `vreg_demo_${project}_${v}`, ...org, projectId: `vprj_demo_${project}`, volunteerId: `vvol_demo_${v}`, status });
  await db.transaction(async (tx) => {
    const org1 = await tx.insert(volOrganizations).values({ id: ORG, name: "Community Operations (demo)", description: "Sample organisation with invented people and projects.", workTypes: ["Environment", "Education", "Food support"], locations: ["Bhubaneswar"], contactEmail: DEMO_COORDINATOR.email, timezone: "Asia/Kolkata", verification: "verified", verificationNote: "Demo organisation", createdBy: coordinator }).onConflictDoNothing().returning();
    if (!org1.length) return; // another demo login is seeding right now
    await tx.insert(volOrgMembers).values({ id: "vmem_demo", ...org, userId: coordinator, role: "admin" });
    await tx.insert(volVolunteers).values([
      V("rm", "Riya Mohanty", ["Teaching", "Mentoring"], ["Education"], ["Weekends"]), V("as", "Arjun Sahu", ["Logistics", "Driving"], ["Food support"], ["Flexible"]), V("pd", "Priya Das", ["First aid", "Outreach"], ["Environment"], ["Saturday"]),
      V("sk", "Sanjay Kumar", ["Photography", "Media"], ["Environment"], ["Sunday"]), V("nb", "Neha Behera", ["Community outreach"], ["Community"], ["Evenings"]),
      V("me", DEMO_VOLUNTEER.name, ["Outreach"], ["Environment"], ["Weekends"], { userId: DEMO_VOLUNTEER.id, email: DEMO_VOLUNTEER.email }),
    ]);
    const P = (id: string, name: string, category: string, days: number, volunteersNeeded: number, status: string, objective: string, outcomeTarget: string, extra = {}) => ({ id: `vprj_demo_${id}`, ...org, name, category, location: "Bhubaneswar", startsAt: at(days), volunteersNeeded, status, objective, outcomeTarget, createdBy: coordinator, publishedAt: status === "draft" ? null : new Date(now - 5 * DAY), ...extra });
    await tx.insert(volProjects).values([
      P("park", "Neighbourhood Park Cleanup", "Environment", 4, 25, "published", "Bring local residents together to clean the public park, separate collected waste and document the work.", "Clean 2 park sections", { safetyNotes: "Wear gloves and closed shoes. Do not handle sharp or medical waste." }),
      P("learn", "Weekend Learning Circle", "Education", 5, 24, "published", "Reading and homework support for school students.", "Support 40 learners"),
      P("food", "Community Food Distribution", "Food support", 7, 25, "draft", "Pack and distribute meals with a local kitchen.", "Distribute 200 meals"),
      P("river", "River Walk Planting", "Environment", -12, 5, "completed", "Plant native saplings along the river walk.", "Plant 100 saplings", { completedAt: new Date(now - 11 * DAY) }),
    ]);
    const done = { verifiedBy: coordinator, verifiedAt: new Date(now - 11 * DAY) };
    await tx.insert(volProjectTasks).values([
      T("park", 0, "Confirm site access and permissions", 1, "in_progress"), T("park", 1, "Site preparation", 5), T("park", 2, "Cleanup team", 12), T("park", 3, "Waste sorting", 4), T("park", 4, "Photo record and evidence", 3),
      T("learn", 0, "Confirm venue and timings", 1), T("learn", 1, "Session leads", 6, "not_started", { sensitive: true }), T("learn", 2, "Learning support", 12, "not_started", { sensitive: true }), T("learn", 3, "Registration desk", 2),
      T("river", 0, "Planting team", 4, "verified", done), T("river", 1, "Photo record and evidence", 1, "verified", done),
    ]);
    await tx.insert(volRegistrations).values([R("park", "pd", "confirmed"), R("park", "sk", "registered"), R("park", "me", "confirmed"), R("learn", "rm", "confirmed"), R("learn", "nb", "registered"), R("river", "pd", "confirmed"), R("river", "sk", "confirmed"), R("river", "me", "confirmed")]);
    await tx.insert(volAssignments).values([
      { id: "vasg_demo_1", ...org, projectId: "vprj_demo_park", taskId: "vtsk_demo_park_2", volunteerId: "vvol_demo_pd", status: "accepted", reason: "available: Saturday" }, { id: "vasg_demo_2", ...org, projectId: "vprj_demo_park", taskId: "vtsk_demo_park_1", volunteerId: "vvol_demo_me", status: "proposed", reason: "interest: Environment" },
      { id: "vasg_demo_3", ...org, projectId: "vprj_demo_river", taskId: "vtsk_demo_river_0", volunteerId: "vvol_demo_pd", status: "completed" },
    ]);
    const X = (id: string, project: string, name: string, quantity: number, unit: string, status: string, source = "") => ({ id: `vres_demo_${id}`, ...org, projectId: `vprj_demo_${project}`, name, quantity, unit, status, source });
    await tx.insert(volResources).values([X("1", "park", "Gloves", 25, "pairs", "received", "Own stock"), X("2", "park", "Collection bags", 50, "bags", "promised", "Local store"), X("3", "park", "Drinking water", 25, "bottles", "needed"), X("4", "learn", "Learning kits", 24, "kits", "needed"), X("5", "river", "Saplings", 100, "plants", "received", "City nursery")]);
    await tx.insert(volMessages).values({ id: "vmsg_demo_1", ...org, projectId: "vprj_demo_park", kind: "reminder", channel: "inapp", audience: "confirmed", subject: "Reminder: Neighbourhood Park Cleanup", body: "A reminder that the park cleanup is this weekend. Gloves and bags are provided. Please tell us if you can no longer come.", createdBy: coordinator });
    const seen = (v: string, minutes: number) => ({ id: `vatt_demo_${v}`, ...org, projectId: "vprj_demo_river", volunteerId: `vvol_demo_${v}`, checkedInAt: at(-12), checkedOutAt: new Date(at(-12).getTime() + minutes * 60_000), minutes, confirmedBy: coordinator });
    await tx.insert(volAttendance).values([seen("pd", 240), seen("sk", 210), seen("me", 240)]);
    await tx.insert(volEvidence).values([{ id: "vevd_demo_1", ...org, projectId: "vprj_demo_river", taskId: "vtsk_demo_river_0", kind: "quantity", note: "Sample entry: saplings planted along the walk.", quantity: 92, unit: "saplings", submittedBy: DEMO_VOLUNTEER.id, submitterName: DEMO_VOLUNTEER.name, status: "verified", reviewedBy: coordinator, reviewedAt: new Date(now - 11 * DAY) }]);
    await tx.insert(volFeedback).values({ id: "vfbk_demo_1", ...org, projectId: "vprj_demo_river", volunteerId: "vvol_demo_me", rating: 5, comment: "Sample feedback: clear instructions." });
  });
}
