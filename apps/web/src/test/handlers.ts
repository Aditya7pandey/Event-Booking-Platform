import { HttpResponse, http } from "msw";

import { makeUser } from "./fixtures";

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

  // Neutral defaults so later pages can mount during auth tests without
  // failing on unhandled requests.
  http.get("*/api/events/search", () => HttpResponse.json([])),
  http.get("*/api/events", () => HttpResponse.json([])),
  http.get("*/api/bookings/me", () => HttpResponse.json([])),
];
