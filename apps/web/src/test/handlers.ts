import { HttpResponse, http } from "msw";

import { makeBooking, makeEvent, makeUser } from "./fixtures";

/**
 * Happy-path handlers. Individual tests override them with `server.use(...)`
 * when they need an error response or want to inspect the request body.
 */
export const handlers = [
  http.post("*/api/auth/register", async ({ request }) => {
    const body = (await request.json()) as { name: string; email: string };

    return HttpResponse.json(
      {
        token: "register-token",
        user: makeUser({ name: body.name, email: body.email }),
      },
      { status: 201 },
    );
  }),

  http.post("*/api/auth/login", async ({ request }) => {
    const body = (await request.json()) as { email: string };

    return HttpResponse.json(
      {
        token: "login-token",
        user: makeUser({ email: body.email }),
      },
      { status: 200 },
    );
  }),

  http.post("*/api/events/:id/book", async ({ request }) => {
    const body = (await request.json()) as { tickets: number };

    return HttpResponse.json(
      makeBooking({
        tickets: body.tickets,
        totalPrice: 100 * body.tickets,
        event: makeEvent(),
      }),
      { status: 201 },
    );
  }),

  http.post("*/api/bookings/:id/cancel", () =>
    HttpResponse.json(makeBooking({ status: "cancelled" }), { status: 200 }),
  ),

  http.get("*/api/events/public", () => HttpResponse.json([])),
  http.get("*/api/events/all", () => HttpResponse.json([])),
  http.get("*/api/events/search", () => HttpResponse.json([])),
  http.get("*/api/events/:id", ({ params }) =>
    HttpResponse.json(makeEvent({ id: String(params.id) })),
  ),
  http.get("*/api/events", () => HttpResponse.json([])),
  http.get("*/api/bookings/me", () => HttpResponse.json([])),

  http.post("*/api/events", async ({ request }) => {
    const body = (await request.json()) as { seats?: number } & Record<
      string,
      unknown
    >;

    return HttpResponse.json(
      makeEvent({ ...body, id: "event-new", seatsAvailable: body.seats ?? 50 }),
      { status: 201 },
    );
  }),

  http.put("*/api/events/:id", async ({ request, params }) => {
    const body = (await request.json()) as Record<string, unknown>;

    return HttpResponse.json(makeEvent({ ...body, id: String(params.id) }), {
      status: 200,
    });
  }),

  http.delete(
    "*/api/events/:id",
    () => new HttpResponse(null, { status: 204 }),
  ),

  http.post("*/api/events/:id/add-seats", async ({ request }) => {
    const body = (await request.json()) as { seats: number };

    return HttpResponse.json(makeEvent({ seatsAvailable: 50 + body.seats }), {
      status: 200,
    });
  }),
];
