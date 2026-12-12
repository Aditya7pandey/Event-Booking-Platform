import { randomUUID } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  api,
  bookEvent,
  cancelBooking,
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
 * Cancellation contract (from the assignment brief)
 *
 * POST /api/bookings/:id/cancel   auth  -> 200 booking with status "cancelled"
 *
 * Rules:
 *   - only the user who made the booking can cancel it (403 otherwise)
 *   - only before the event starts (400 afterwards)
 *   - cancelling returns the booking's tickets to seatsAvailable
 *   - a booking cannot be cancelled twice (409)
 */
describe("booking cancellation", () => {
  let adminToken: string;
  let userToken: string;
  let otherToken: string;
  let event: { id: string };

  async function book(tickets = 3) {
    const response = await bookEvent(userToken, event.id, tickets);

    if (response.status !== 201) {
      throw new Error(
        `Could not create booking: ${response.status} ${JSON.stringify(response.body)}`,
      );
    }

    return response.body;
  }

  beforeEach(async () => {
    await resetDb();
    adminToken = (await registerAdmin()).token;
    userToken = (await registerRegularUser()).token;
    otherToken = (await registerRegularUser()).token;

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

  it("lets the owner cancel and returns the tickets to availability", async () => {
    const booking = await book(3);

    const { event: afterBooking } = await getEvent(adminToken, event.id);
    expect(afterBooking.seatsAvailable).toBe(47);

    const response = await cancelBooking(userToken, booking.id);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: booking.id,
      status: "cancelled",
    });

    const { event: afterCancel } = await getEvent(adminToken, event.id);
    expect(afterCancel.seatsAvailable).toBe(50);

    const bookings = await myBookings(userToken);
    expect(
      bookings.body.find((item: { id: string }) => item.id === booking.id),
    ).toMatchObject({ status: "cancelled" });
  });

  it("rejects a cancellation by anyone other than the owner", async () => {
    const booking = await book(3);

    for (const token of [otherToken, adminToken]) {
      const response = await cancelBooking(token, booking.id);

      expect(response.status).toBe(403);
      expect(errorText(response.body)).toEqual(expect.any(String));
    }

    const { event: unchanged } = await getEvent(adminToken, event.id);
    expect(unchanged.seatsAvailable).toBe(47);

    const bookings = await myBookings(userToken);
    expect(
      bookings.body.find((item: { id: string }) => item.id === booking.id),
    ).toMatchObject({ status: "confirmed" });
  });

  it("cannot cancel the same booking twice", async () => {
    const booking = await book(3);

    const first = await cancelBooking(userToken, booking.id);
    expect(first.status).toBe(200);

    const second = await cancelBooking(userToken, booking.id);

    expect(second.status).toBe(409);
    expect(errorText(second.body)).toEqual(expect.any(String));

    const { event: unchanged } = await getEvent(adminToken, event.id);
    expect(unchanged.seatsAvailable).toBe(50);
  });

  it("cannot cancel after the event has started", async () => {
    const booking = await book(2);

    const update = await updateEvent(adminToken, event.id, {
      date: pastDate(1),
    });
    expect(update.status).toBe(200);

    const response = await cancelBooking(userToken, booking.id);

    expect(response.status).toBe(400);
    expect(errorText(response.body)).toEqual(expect.any(String));

    const bookings = await myBookings(userToken);
    expect(
      bookings.body.find((item: { id: string }) => item.id === booking.id),
    ).toMatchObject({ status: "confirmed" });
  });

  it("returns only the cancelled booking's tickets", async () => {
    const first = await book(2);
    const second = await book(3);

    const { event: afterBookings } = await getEvent(adminToken, event.id);
    expect(afterBookings.seatsAvailable).toBe(45);

    const cancelFirst = await cancelBooking(userToken, first.id);
    expect(cancelFirst.status).toBe(200);

    const { event: afterFirstCancel } = await getEvent(adminToken, event.id);
    expect(afterFirstCancel.seatsAvailable).toBe(47);

    const cancelSecond = await cancelBooking(userToken, second.id);
    expect(cancelSecond.status).toBe(200);

    const { event: afterSecondCancel } = await getEvent(adminToken, event.id);
    expect(afterSecondCancel.seatsAvailable).toBe(50);
  });

  it("requires authentication", async () => {
    const booking = await book(1);

    const response = await api().post(`/api/bookings/${booking.id}/cancel`);

    expect(response.status).toBe(401);
  });

  it("returns 404 for an unknown booking", async () => {
    const response = await cancelBooking(userToken, randomUUID());

    expect(response.status).toBe(404);
    expect(errorText(response.body)).toEqual(expect.any(String));
  });
});
