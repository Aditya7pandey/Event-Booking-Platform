import { randomUUID } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  addSeats,
  api,
  createEvent,
  deleteEvent,
  errorText,
  futureDate,
  getEvent,
  listEvents,
  pastDate,
  registerAdmin,
  registerRegularUser,
  uniqueEventCode,
  updateEvent,
  validEvent,
} from "./helpers/api";
import { prisma, resetDb } from "./helpers/db";

/**
 * Event API contract (from the assignment brief)
 *
 * POST   /api/events              admin  201 event
 * GET    /api/events              auth   200 upcoming events, ascending by date
 * PUT    /api/events/:id          admin  200 updated event
 * DELETE /api/events/:id          admin  204
 * POST   /api/events/:id/add-seats admin 200 updated event
 *
 * Event shape:
 *   { id, code, name, venue, category, date, price, seatsAvailable }
 * Create body:
 *   { code, name, venue, category, date, price, seats }
 *
 * Rules:
 *   - event codes are unique (409 on create/update)
 *   - price and seats must be positive; seats must be a whole number
 *   - only upcoming events appear in the list
 *   - creating/updating an event in the past is allowed; booking one is not
 *   - all event routes require a valid Bearer token; mutations require admin
 */
describe("events API", () => {
  let adminToken: string;

  beforeEach(async () => {
    await resetDb();
    adminToken = (await registerAdmin()).token;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("POST /api/events", () => {
    it("creates an event as an admin", async () => {
      const { payload, response } = await createEvent(adminToken, {
        name: "Rock Night",
        venue: "Madison Square Garden",
        category: "concert",
        price: 100,
        seats: 50,
      });

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        code: payload.code,
        name: payload.name,
        venue: payload.venue,
        category: payload.category,
        seatsAvailable: payload.seats,
      });
      expect(response.body.id).toEqual(expect.any(String));
      expect(Number(response.body.price)).toBe(payload.price);
      expect(new Date(response.body.date).toISOString()).toBe(
        new Date(payload.date).toISOString(),
      );
    });

    it("requires authentication", async () => {
      const response = await api().post("/api/events").send(validEvent());

      expect(response.status).toBe(401);
    });

    it("rejects a non-admin user", async () => {
      const user = await registerRegularUser();

      const response = await api()
        .post("/api/events")
        .set({ Authorization: `Bearer ${user.token}` })
        .send(validEvent());

      expect(response.status).toBe(403);
      expect(errorText(response.body)).toEqual(expect.any(String));
    });

    it("rejects an event code that already exists", async () => {
      const { payload } = await createEvent(adminToken);
      const response = await createEvent(adminToken, {
        code: payload.code,
        name: "Another Event",
      });

      expect(response.response.status).toBe(409);
      expect(errorText(response.response.body)).toEqual(expect.any(String));
    });

    it.each([
      "code",
      "name",
      "venue",
      "category",
      "date",
      "price",
      "seats",
    ] as const)("rejects a payload without %s", async (field) => {
      const payload: Record<string, unknown> = { ...validEvent() };
      delete payload[field];

      const response = await api()
        .post("/api/events")
        .set({ Authorization: `Bearer ${adminToken}` })
        .send(payload);

      expect(response.status).toBe(400);
      expect(errorText(response.body)).toEqual(expect.any(String));
    });

    it.each([
      ["zero seats", { seats: 0 }],
      ["negative seats", { seats: -5 }],
      ["fractional seats", { seats: 1.5 }],
      ["negative price", { price: -1 }],
      ["unparseable date", { date: "not-a-date" }],
      ["blank code", { code: "   " }],
    ])("rejects %s", async (_label, overrides) => {
      const response = await api()
        .post("/api/events")
        .set({ Authorization: `Bearer ${adminToken}` })
        .send(validEvent(overrides));

      expect(response.status).toBe(400);
      expect(errorText(response.body)).toEqual(expect.any(String));
    });
  });

  describe("GET /api/events", () => {
    it("requires authentication", async () => {
      const response = await api().get("/api/events");

      expect(response.status).toBe(401);
    });

    it("lists only upcoming events in ascending date order", async () => {
      const past = await createEvent(adminToken, {
        code: uniqueEventCode("PAST"),
        date: pastDate(2),
      });
      expect(past.response.status).toBe(201);

      const later = await createEvent(adminToken, {
        name: "Later Event",
        date: futureDate(20),
      });
      expect(later.response.status).toBe(201);

      const sooner = await createEvent(adminToken, {
        name: "Sooner Event",
        date: futureDate(3),
      });
      expect(sooner.response.status).toBe(201);

      const response = await listEvents(adminToken);

      expect(response.status).toBe(200);
      expect(response.body.map((event: { id: string }) => event.id)).toEqual([
        sooner.response.body.id,
        later.response.body.id,
      ]);
      expect(
        response.body.every(
          (event: { seatsAvailable: unknown }) =>
            typeof event.seatsAvailable === "number",
        ),
      ).toBe(true);
    });
  });

  describe("PUT /api/events/:id", () => {
    it("updates an event as an admin", async () => {
      const { response: created } = await createEvent(adminToken);
      expect(created.status).toBe(201);

      const response = await updateEvent(adminToken, created.body.id, {
        name: "Updated Name",
        venue: "Updated Venue",
        category: "theatre",
        price: 180,
      });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        id: created.body.id,
        name: "Updated Name",
        venue: "Updated Venue",
        category: "theatre",
      });
      expect(Number(response.body.price)).toBe(180);

      const { event } = await getEvent(adminToken, created.body.id);
      expect(event).toMatchObject({
        name: "Updated Name",
        venue: "Updated Venue",
        category: "theatre",
      });
    });

    it("rejects a code that belongs to another event", async () => {
      const first = await createEvent(adminToken);
      const second = await createEvent(adminToken);
      expect(first.response.status).toBe(201);
      expect(second.response.status).toBe(201);

      const response = await updateEvent(adminToken, second.response.body.id, {
        code: first.response.body.code,
      });

      expect(response.status).toBe(409);
      expect(errorText(response.body)).toEqual(expect.any(String));
    });

    it("requires authentication", async () => {
      const { response: created } = await createEvent(adminToken);

      const response = await api()
        .put(`/api/events/${created.body.id}`)
        .send({ name: "No Token" });

      expect(response.status).toBe(401);
    });

    it("rejects a non-admin user", async () => {
      const { response: created } = await createEvent(adminToken);
      const user = await registerRegularUser();

      const response = await api()
        .put(`/api/events/${created.body.id}`)
        .set({ Authorization: `Bearer ${user.token}` })
        .send({ name: "Not Allowed" });

      expect(response.status).toBe(403);
      expect(errorText(response.body)).toEqual(expect.any(String));
    });

    it("returns 404 for an unknown event", async () => {
      const response = await updateEvent(adminToken, randomUUID(), {
        name: "Ghost",
      });

      expect(response.status).toBe(404);
      expect(errorText(response.body)).toEqual(expect.any(String));
    });
  });

  describe("DELETE /api/events/:id", () => {
    it("deletes an event as an admin", async () => {
      const { response: created } = await createEvent(adminToken);
      expect(created.status).toBe(201);

      const response = await deleteEvent(adminToken, created.body.id);

      expect(response.status).toBe(204);

      const { response: listed } = await listEvents(adminToken);
      expect(
        listed.body.some(
          (event: { id: string }) => event.id === created.body.id,
        ),
      ).toBe(false);
    });

    it("requires authentication", async () => {
      const { response: created } = await createEvent(adminToken);

      const response = await api().delete(`/api/events/${created.body.id}`);

      expect(response.status).toBe(401);
    });

    it("rejects a non-admin user", async () => {
      const { response: created } = await createEvent(adminToken);
      const user = await registerRegularUser();

      const response = await api()
        .delete(`/api/events/${created.body.id}`)
        .set({ Authorization: `Bearer ${user.token}` });

      expect(response.status).toBe(403);
      expect(errorText(response.body)).toEqual(expect.any(String));
    });

    it("returns 404 for an unknown event", async () => {
      const response = await deleteEvent(adminToken, randomUUID());

      expect(response.status).toBe(404);
      expect(errorText(response.body)).toEqual(expect.any(String));
    });
  });

  describe("POST /api/events/:id/add-seats", () => {
    it("adds seats as an admin", async () => {
      const { response: created } = await createEvent(adminToken, {
        seats: 50,
      });
      expect(created.status).toBe(201);

      const response = await addSeats(adminToken, created.body.id, 25);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        id: created.body.id,
        seatsAvailable: 75,
      });
    });

    it("requires authentication", async () => {
      const { response: created } = await createEvent(adminToken);

      const response = await api()
        .post(`/api/events/${created.body.id}/add-seats`)
        .send({ seats: 10 });

      expect(response.status).toBe(401);
    });

    it("rejects a non-admin user", async () => {
      const { response: created } = await createEvent(adminToken);
      const user = await registerRegularUser();

      const response = await api()
        .post(`/api/events/${created.body.id}/add-seats`)
        .set({ Authorization: `Bearer ${user.token}` })
        .send({ seats: 10 });

      expect(response.status).toBe(403);
      expect(errorText(response.body)).toEqual(expect.any(String));
    });

    it.each([
      ["zero seats", 0],
      ["negative seats", -5],
      ["fractional seats", 1.5],
      ["missing seats", undefined],
    ])(
      "rejects %s and leaves availability unchanged",
      async (_label, seats) => {
        const { response: created } = await createEvent(adminToken, {
          seats: 50,
        });

        const response = await addSeats(adminToken, created.body.id, seats);

        expect(response.status).toBe(400);
        expect(errorText(response.body)).toEqual(expect.any(String));

        const { event } = await getEvent(adminToken, created.body.id);
        expect(event.seatsAvailable).toBe(50);
      },
    );

    it("returns 404 for an unknown event", async () => {
      const response = await addSeats(adminToken, randomUUID(), 10);

      expect(response.status).toBe(404);
      expect(errorText(response.body)).toEqual(expect.any(String));
    });
  });
});
