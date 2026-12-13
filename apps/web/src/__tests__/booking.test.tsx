import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import { signInAs } from "../test/auth";
import { makeBooking, makeEvent } from "../test/fixtures";
import { renderApp } from "../test/render";
import { server } from "../test/server";

/**
 * Booking flow contract
 *
 * - Clicking "Book" on an event card navigates to /events/:id/book.
 * - That route is protected and fetches GET /api/events to find the event.
 * - The page shows "Book tickets" and the event summary (name, venue, price).
 * - "Tickets" is a number input that defaults to 1; "Total: $<price * tickets>"
 *   updates as the number changes.
 * - "Confirm booking" POSTs { tickets } to /api/events/:id/book with the
 *   bearer token, then navigates to /bookings.
 * - Failures are shown in role="alert" and keep the user on the page.
 * - A missing event shows "Event not found".
 */
const event = makeEvent({
  id: "event-1",
  name: "Rock Night",
  venue: "Madison Square Garden",
  price: 100,
  seatsAvailable: 50,
});

async function openBookingPage() {
  signInAs();
  server.use(http.get("*/api/events", () => HttpResponse.json([event])));

  renderApp(`/events/${event.id}/book`);
  await screen.findByRole("heading", { name: /book tickets/i });
}

describe("booking flow", () => {
  it("opens the booking page when Book is clicked", async () => {
    signInAs();
    server.use(http.get("*/api/events", () => HttpResponse.json([event])));

    renderApp("/");
    const card = await screen.findByRole("article", { name: /rock night/i });
    const user = userEvent.setup();
    await user.click(within(card).getByRole("button", { name: /book/i }));

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        `/events/${event.id}/book`,
      ),
    );
  });

  it("redirects unauthenticated visitors to the login page", async () => {
    renderApp(`/events/${event.id}/book`);

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/login$/),
    );
  });

  it("shows the event summary and a default total for one ticket", async () => {
    await openBookingPage();

    expect(screen.getAllByText(/rock night/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/madison square garden/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Tickets")).toHaveValue(1);
    expect(screen.getByText(/total/i)).toHaveTextContent("$100");
  });

  it("updates the total when the ticket count changes", async () => {
    await openBookingPage();

    fireEvent.change(screen.getByLabelText("Tickets"), {
      target: { value: "3" },
    });

    await waitFor(() =>
      expect(screen.getByText(/total/i)).toHaveTextContent("$300"),
    );
  });

  it("posts the ticket count with the bearer token", async () => {
    let body: { tickets?: number } | null = null;
    let authorization: string | null = null;

    await openBookingPage();
    server.use(
      http.post("*/api/events/:id/book", async ({ request }) => {
        body = (await request.json()) as { tickets?: number };
        authorization = request.headers.get("Authorization");

        return HttpResponse.json(makeBooking({ tickets: body.tickets ?? 1 }), {
          status: 201,
        });
      }),
    );

    const user = userEvent.setup();
    fireEvent.change(screen.getByLabelText("Tickets"), {
      target: { value: "2" },
    });
    await user.click(screen.getByRole("button", { name: /confirm booking/i }));

    await waitFor(() => expect(body).not.toBeNull());
    expect(body!.tickets).toBe(2);
    expect(authorization).toBe("Bearer test-token");
  });

  it("navigates to My Bookings after a successful booking", async () => {
    await openBookingPage();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /confirm booking/i }));

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/bookings$/),
    );
  });

  it("shows the server error and stays on the page when booking fails", async () => {
    await openBookingPage();
    server.use(
      http.post("*/api/events/:id/book", () =>
        HttpResponse.json(
          { message: "Not enough seats available" },
          { status: 400 },
        ),
      ),
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /confirm booking/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/not enough seats available/i);
    expect(screen.getByTestId("location")).toHaveTextContent(
      `/events/${event.id}/book`,
    );
  });

  it("shows Event not found when the event does not exist", async () => {
    signInAs();
    server.use(http.get("*/api/events", () => HttpResponse.json([])));

    renderApp("/events/missing/book");

    expect(await screen.findByText(/event not found/i)).toBeInTheDocument();
  });
});
