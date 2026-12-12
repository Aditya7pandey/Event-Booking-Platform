import prisma from "@repo/db";

/**
 * Test-side database access.
 *
 * The HTTP tests stay black box; Prisma is used only for arrangement and for
 * state the public API cannot expose yet (promoting an admin, resetting tables).
 */
export { prisma };

/**
 * Clears the tables the API suites touch. `CASCADE` also truncates tables that
 * reference events or users (for example bookings), so this keeps working as
 * relations are added without listing every table here.
 */
export async function resetDb() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "Event", "User" RESTART IDENTITY CASCADE',
  );
}
