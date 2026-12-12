import prisma from "@repo/db";

/**
 * Test-side database access.
 *
 * The HTTP tests stay black box; Prisma is used only for arrangement and for
 * state the public API cannot expose yet (promoting an admin, resetting tables).
 */
export { prisma };

/**
 * Clears the tables the event suite touches. Events reference users, so they
 * must be removed first.
 */
export async function resetDb() {
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();
}
