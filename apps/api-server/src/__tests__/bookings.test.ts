import { randomUUID } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  api,
  bookEvent,
  createEvent,
  errorText,
  futureDate,
  getEvent,
  myBookings,
  pastDate,
  registerAdmin,
  registerRegularUser,
  updateEvent,
} from "./helpers/api";
import { prisma, resetDb } from "./helpers/db";

/**
 * Booking API contract (from the assignment brief)
 *
 * POST /api/events/:id/book   auth  { tickets } -> 201 booking
 * GET  /api/bookings/me       auth  -> 200 bookings for the logged-in user
 *
 * Booking shape:
 *   { id, userId, eventId, tickets, totalPrice, status, bookedAt }
 *
 * Rules:
 *   - tickets must be a whole number >= 1 and <= seatsAvailable
 *   - an invalid request leaves seatsAvailable unchanged
 *   - a past event cannot be booked
 *   - totalPrice is `event.price * tickets` at booking time (a snapshot)
 *   - status is "confirmed"; cancellation is covered separately
 *   - seatsAvailable decreases by the number of tickets booked
 */
describe("bookings API", () => {
  let adminToken: string;
  let userToken: string;
  let userId: string;
  let event: { id: string; price: number; seatsAvailable: number };

  beforeEach(async () => {
    await resetDb();
    adminToken = (await registerAdmin()).token;

    const user = await registerRegularUser();
    userToken = user.token;
    userId = user.user.id;

    const { response } = await createEvent(adminToken, {
      price: 100,
      seats: 50,
      date: futureDate(7),
    });

    if (response.status !== 201) {
      throw new Error(
        `Could not seed event: ${response.status} ${JSON.stringify(response.body)}`,
      );
    }

    event = response.body;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("POST /api/events/:id/book", () => {
    it("books tickets and records the booking", async () => {
      const response = await bookEvent(userToken, event.id, 2);

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        userId,
        eventId: event.id,
        tickets: 2,
        status: "confirmed",
      });
      expect(response.body.id).toEqual(expect.any(String));
      expect(Number(response.body.totalPrice)).toBe(200);
      expect(Number.isNaN(Date.parse(response.body.bookedAt))).toBe(false);

      const { event: updated } = await getEvent(adminToken, event.id);
      expect(updated.seatsAvailable).toBe(48);
    });

    it("requires authentication", async () => {
      const response = await api()
        .post(`/api/events/${event.id}/book`)
        .send({ tickets: 1 });

      expect(response.status).toBe(401);
    });

    it("returns 404 for an unknown event", async () => {
      const response = await bookEvent(userToken, randomUUID(), 1);

      expect(response.status).toBe(404);
      expect(errorText(response.body)).toEqual(expect.any(String));
    });

    it.each([
      ["zero", 0],
      ["negative", -1],
      ["fractional", 1.5],
      ["non-numeric", "two"],
      ["missing", undefined],
    ])(
      "rejects %s tickets and leaves availability unchanged",
      async (_label, tickets) => {
        const response = await bookEvent(userToken, event.id, tickets);

        expect(response.status).toBe(400);
        expect(errorText(response.body)).toEqual(expect.any(String));

        const { event: unchanged } = await getEvent(adminToken, event.id);
        expect(unchanged.seatsAvailable).toBe(50);

        const bookings = await myBookings(userToken);
        expect(bookings.body).toEqual([]);
      },
    );

    it("rejects more tickets than are available", async () => {
      const response = await bookEvent(userToken, event.id, 51);

      expect(response.status).toBe(400);
      expect(errorText(response.body)).toEqual(expect.any(String));

      const { event: unchanged } = await getEvent(adminToken, event.id);
      expect(unchanged.seatsAvailable).toBe(50);

      const bookings = await myBookings(userToken);
      expect(bookings.body).toEqual([]);
    });

    it("allows booking every remaining seat, then rejects another booking", async () => {
      const response = await bookEvent(userToken, event.id, 50);

      expect(response.status).toBe(201);

      const { event: soldOut } = await getEvent(adminToken, event.id);
      expect(soldOut.seatsAvailable).toBe(0);

      const overflow = await bookEvent(userToken, event.id, 1);
      expect(overflow.status).toBe(400);
      expect(errorText(overflow.body)).toEqual(expect.any(String));
    });

    it("rejects a booking for an event that has already started", async () => {
      const update = await updateEvent(adminToken, event.id, {
        date: pastDate(1),
      });
      expect(update.status).toBe(200);

      const response = await bookEvent(userToken, event.id, 1);

      expect(response.status).toBe(400);
      expect(errorText(response.body)).toEqual(expect.any(String));

      const bookings = await myBookings(userToken);
      expect(bookings.body).toEqual([]);
    });

    it("snapshots the total price at booking time", async () => {
      const booking = await bookEvent(userToken, event.id, 2);
      expect(booking.status).toBe(201);

      const update = await updateEvent(adminToken, event.id, { price: 500 });
      expect(update.status).toBe(200);

      const bookings = await myBookings(userToken);
      expect(bookings.status).toBe(200);
      expect(Number(bookings.body[0].totalPrice)).toBe(200);

      const { event: repriced } = await getEvent(adminToken, event.id);
      expect(Number(repriced.price)).toBe(500);
    });
  });

  describe("GET /api/bookings/me", () => {
    it("requires authentication", async () => {
      const response = await api().get("/api/bookings/me");

      expect(response.status).toBe(401);
    });

    it("returns an empty list for a user with no bookings", async () => {
      const response = await myBookings(userToken);

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });

    it("returns only the logged-in user's bookings", async () => {
      const other = await registerRegularUser();
      const otherEvent = await createEvent(adminToken, {
        name: "Other Event",
        date: futureDate(9),
      });
      expect(otherEvent.response.status).toBe(201);

      const mine = await bookEvent(userToken, event.id, 1);
      const theirs = await bookEvent(
        other.token,
        otherEvent.response.body.id,
        2,
      );
      expect(mine.status).toBe(201);
      expect(theirs.status).toBe(201);

      const response = await myBookings(userToken);

      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(1);
      expect(response.body[0]).toMatchObject({
        id: mine.body.id,
        eventId: event.id,
        userId,
      });

      const otherBookings = await myBookings(other.token);
      expect(otherBookings.body).toHaveLength(1);
      expect(otherBookings.body[0]).toMatchObject({
        id: theirs.body.id,
        eventId: otherEvent.response.body.id,
        userId: other.user.id,
      });
    });
  });
});
