/**
 * Seed: default settings, the first admin (Phase 1) and the launch courses (Phase 2).
 * Safe to run again: each step only adds what is missing.
 * The first admin gets a set-password link printed here; no password is ever
 * stored in env files or the repo (NFR-1.8).
 *
 *   SEED_ADMIN_EMAIL=owner@aclacademysl.com SEED_ADMIN_NAME="ACL Owner" npx prisma db seed
 */
import { ACL_CONTACT } from "../src/config/contact";
import { setPasswordLink } from "../scripts/admin-links";
import { scriptDb } from "../scripts/db";
import { LAUNCH_COURSES } from "./seed-data/launch-courses";

type Db = ReturnType<typeof scriptDb>;

async function audit(db: Db, entity: string, entityId: string, after: object) {
  await db.auditLog.create({
    data: { action: "create", entity, entityId, after: { ...after, via: "seed" } },
  });
}

async function seedSettings(db: Db) {
  if (!(await db.setting.findUnique({ where: { key: "contact" } }))) {
    await db.setting.create({ data: { key: "contact", value: { ...ACL_CONTACT } } });
    console.log("✓ Default contact details saved");
  }
}

async function seedFirstAdmin(db: Db) {
  const admins = await db.user.count({ where: { role: "admin", archivedAt: null } });
  if (admins > 0) {
    console.log(`✓ ${admins} admin(s) already exist; no admin created`);
    return;
  }
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const name = process.env.SEED_ADMIN_NAME?.trim();
  if (!email || !name) {
    console.log("! No admin yet. Set SEED_ADMIN_EMAIL and SEED_ADMIN_NAME and run the seed again.");
    return;
  }
  const user = await db.user.create({ data: { email, name, role: "admin" } });
  await audit(db, "User", user.id, { email, name, role: "admin" });
  console.log(`✓ First admin created: ${name} <${email}>`);
  console.log(
    `\n  Set the password here (valid 72 hours):\n  ${await setPasswordLink(db, user.id)}\n`,
  );
}

/** Launch courses and their batches (spec A1.2, B6 Phase 2). Adds only what is missing. */
async function seedCourses(db: Db) {
  for (const { batches, ...c } of LAUNCH_COURSES) {
    let course = await db.course.findFirst({ where: { code: c.code, archivedAt: null } });
    if (!course) {
      course = await db.course.create({
        data: { ...c, mockPrices: c.mockPrices ?? undefined },
      });
      await audit(db, "Course", course.id, { name: c.name, code: c.code });
      console.log(`✓ Course ${c.code}: ${c.name}`);
    }
    for (const b of batches) {
      const exists = await db.batch.findFirst({
        where: { courseId: course.id, code: b.code, archivedAt: null },
      });
      if (exists) continue;
      const isBatch = c.grouping === "batch";
      const batch = await db.batch.create({
        data: {
          courseId: course.id,
          code: b.code,
          status: b.status,
          fee: isBatch ? c.defaultFee : null,
          defaultPlan: isBatch ? c.defaultPlan : null,
        },
      });
      await audit(db, "Batch", batch.id, { course: c.code, code: b.code, status: b.status });
      console.log(`  ✓ ${isBatch ? "Batch" : "Session"} ${b.code}`);
    }
  }
}

async function main() {
  const db = scriptDb();
  try {
    await seedSettings(db);
    await seedFirstAdmin(db);
    await seedCourses(db);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
