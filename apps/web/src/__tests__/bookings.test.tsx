import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import { signInAs } from "../test/auth";
import { makeBooking, makeEvent, type BookingFixture } from "../test/fixtures";
import { renderApp } from "../test/render";
import { server } from "../test/server";

/**
 * My Bookings contract
 *
 * - /bookings is protected and loads GET /api/bookings/me with the bearer
 *   token. The page heading is "My Bookings".
 * - While pending it shows "Loading bookings..."; on failure the server
 *   message renders in role="alert"; an empty list shows "No bookings yet".
 * - Each booking is an <article> named after its event and shows the ticket
 *   count, total price and status ("Confirmed" or "Cancelled").
 * - Confirmed bookings have a "Cancel booking" button that POSTs to
 *   /api/bookings/:id/cancel; afterwards the card reads "Cancelled" and the
 *   button is gone.
 * - Cancelled bookings never show the button.
 */
const booking = makeBooking({
  id: "booking-1",
  tickets: 2,
  totalPrice: 200,
  status: "confirmed",
  event: makeEvent({ name: "Rock Night", venue: "Madison Square Garden" }),
});

async function openBookings() {
  signInAs();
  server.use(http.get("*/api/bookings/me", () => HttpResponse.json([booking])));

  renderApp("/bookings");
  await screen.findByRole("heading", { name: /my bookings/i });
}

describe("my bookings", () => {
  it("redirects unauthenticated visitors to the login page", async () => {
    renderApp("/bookings");

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/login$/),
    );
  });

  it("renders each booking with its event details and status", async () => {
    await openBookings();

    const card = await screen.findByRole("article", { name: /rock night/i });
    expect(within(card).getByText(/2 tickets/i)).toBeInTheDocument();
    expect(within(card).getByText("$200")).toBeInTheDocument();
    expect(within(card).getByText(/confirmed/i)).toBeInTheDocument();
    expect(
      within(card).getByRole("button", { name: /cancel booking/i }),
    ).toBeEnabled();
  });

  it("sends the stored token when loading bookings", async () => {
    let authorization: string | null = null;
    signInAs(undefined, "bookings-token");
    server.use(
      http.get("*/api/bookings/me", ({ request }) => {
        authorization = request.headers.get("Authorization");
        return HttpResponse.json([booking]);
      }),
    );

    renderApp("/bookings");
    await screen.findByRole("article", { name: /rock night/i });

    expect(authorization).toBe("Bearer bookings-token");
  });

  it("shows a loading state while bookings are pending", async () => {
    signInAs();
    server.use(
      http.get("*/api/bookings/me", async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
        return HttpResponse.json([]);
      }),
    );

    renderApp("/bookings");

    expect(screen.getByText(/loading bookings/i)).toBeInTheDocument();

    await waitFor(() =>
      expect(screen.getByText(/no bookings yet/i)).toBeInTheDocument(),
    );
  });

  it("shows the server error when bookings cannot be loaded", async () => {
    signInAs();
    server.use(
      http.get("*/api/bookings/me", () =>
        HttpResponse.json(
          { message: "Unable to retrieve bookings" },
          { status: 500 },
        ),
      ),
    );

    renderApp("/bookings");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/unable to retrieve bookings/i);
  });

  it("shows an empty state when there are no bookings", async () => {
    signInAs();
    server.use(http.get("*/api/bookings/me", () => HttpResponse.json([])));

    renderApp("/bookings");

    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument();
  });

  it("cancels a booking and flips its status to Cancelled", async () => {
    let items: BookingFixture[] = [booking];
    let cancelledId: string | null = null;

    signInAs();
    server.use(
      http.get("*/api/bookings/me", () => HttpResponse.json(items)),
      http.post("*/api/bookings/:id/cancel", ({ params }) => {
        cancelledId = String(params.id);
        items = items.map((item) => ({ ...item, status: "cancelled" }));
        return HttpResponse.json(items[0], { status: 200 });
      }),
    );

    renderApp("/bookings");
    const card = await screen.findByRole("article", { name: /rock night/i });

    const user = userEvent.setup();
    await user.click(
      within(card).getByRole("button", { name: /cancel booking/i }),
    );

    await waitFor(() => expect(cancelledId).toBe("booking-1"));
    expect(await within(card).findByText(/cancelled/i)).toBeInTheDocument();
    expect(
      within(card).queryByRole("button", { name: /cancel booking/i }),
    ).not.toBeInTheDocument();
  });

  it("does not offer cancellation for an already cancelled booking", async () => {
    signInAs();
    server.use(
      http.get("*/api/bookings/me", () =>
        HttpResponse.json([{ ...booking, status: "cancelled" }]),
      ),
    );

    renderApp("/bookings");
    const card = await screen.findByRole("article", { name: /rock night/i });

    expect(within(card).getByText(/cancelled/i)).toBeInTheDocument();
    expect(
      within(card).queryByRole("button", { name: /cancel booking/i }),
    ).not.toBeInTheDocument();
  });
});
