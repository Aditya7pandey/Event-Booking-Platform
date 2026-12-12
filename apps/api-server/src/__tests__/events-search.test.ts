import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  api,
  createEvent,
  futureDate,
  registerAdmin,
  searchEvents,
} from "./helpers/api";
import { prisma, resetDb } from "./helpers/db";

/**
 * GET /api/events/search?name=&venue=&category=&from=&to=&minPrice=&maxPrice=
 *
 * - requires a Bearer token
 * - string filters are case-insensitive partial matches
 * - `from`/`to` filter the event date inclusively
 * - `minPrice`/`maxPrice` filter the ticket price inclusively
 * - all provided filters are combined with AND
 * - results are ordered by date ascending
 */
describe("GET /api/events/search", () => {
  let adminToken: string;
  let rock: { id: string };
  let tech: { id: string };
  let jazz: { id: string };

  async function seed(overrides: Parameters<typeof createEvent>[1]) {
    const { response } = await createEvent(adminToken, overrides);

    if (response.status !== 201) {
      throw new Error(
        `Could not seed event: ${response.status} ${JSON.stringify(response.body)}`,
      );
    }

    return response.body;
  }

  beforeEach(async () => {
    await resetDb();
    adminToken = (await registerAdmin()).token;

    rock = await seed({
      name: "Rock Night",
      venue: "Madison Square Garden",
      category: "concert",
      date: futureDate(5),
      price: 100,
      seats: 50,
    });

    tech = await seed({
      name: "Tech Conference",
      venue: "Convention Center",
      category: "conference",
      date: futureDate(10),
      price: 250,
      seats: 100,
    });

    jazz = await seed({
      name: "Jazz Evening",
      venue: "Blue Note",
      category: "concert",
      date: futureDate(15),
      price: 60,
      seats: 30,
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("requires authentication", async () => {
    const response = await api().get("/api/events/search");

    expect(response.status).toBe(401);
  });

  it("matches by name, ignoring case", async () => {
    const response = await searchEvents(adminToken, { name: "rock" });

    expect(response.status).toBe(200);
    expect(response.body.map((event: { id: string }) => event.id)).toEqual([
      rock.id,
    ]);
    expect(response.body[0]).toMatchObject({
      code: expect.any(String),
      venue: "Madison Square Garden",
      category: "concert",
      seatsAvailable: 50,
    });
  });

  it("matches by venue", async () => {
    const response = await searchEvents(adminToken, { venue: "convention" });

    expect(response.status).toBe(200);
    expect(response.body.map((event: { id: string }) => event.id)).toEqual([
      tech.id,
    ]);
  });

  it("matches by category", async () => {
    const response = await searchEvents(adminToken, { category: "concert" });

    expect(response.status).toBe(200);
    expect(response.body.map((event: { id: string }) => event.id)).toEqual([
      rock.id,
      jazz.id,
    ]);
  });

  it("matches an inclusive date range", async () => {
    const response = await searchEvents(adminToken, {
      from: futureDate(4),
      to: futureDate(11),
    });

    expect(response.status).toBe(200);
    expect(response.body.map((event: { id: string }) => event.id)).toEqual([
      rock.id,
      tech.id,
    ]);
  });

  it("matches an inclusive price range", async () => {
    const response = await searchEvents(adminToken, {
      minPrice: 70,
      maxPrice: 200,
    });

    expect(response.status).toBe(200);
    expect(response.body.map((event: { id: string }) => event.id)).toEqual([
      rock.id,
    ]);
  });

  it("combines filters with AND", async () => {
    const response = await searchEvents(adminToken, {
      category: "concert",
      maxPrice: 80,
    });

    expect(response.status).toBe(200);
    expect(response.body.map((event: { id: string }) => event.id)).toEqual([
      jazz.id,
    ]);
  });

  it("returns an empty list when nothing matches", async () => {
    const response = await searchEvents(adminToken, { name: "zzz-nothing" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });
});
