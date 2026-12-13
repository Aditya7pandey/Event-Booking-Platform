import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import { signInAs } from "../test/auth";
import { makeBooking, makeEvent } from "../test/fixtures";
import { renderApp } from "../test/render";
import { server } from "../test/server";

const event = makeEvent({
  id: "event-1",
  name: "Rock Night",
  venue: "Madison Square Garden",
  price: 100,
  seatsAvailable: 50,
});

async function openDetailsPage() {
  signInAs();
  server.use(http.get("*/api/events/:id", () => HttpResponse.json(event)));

  renderApp(`/events/${event.id}`);
  await screen.findByRole("heading", { name: /rock night/i });
}

describe("event details and booking flow", () => {
  it("opens the event details page when Book Tickets is clicked on an event card", async () => {
    signInAs();
    server.use(
      http.get("*/api/events", () => HttpResponse.json([event])),
      http.get("*/api/events/:id", () => HttpResponse.json(event)),
    );

    renderApp("/");
    const card = await screen.findByRole("article", { name: /rock night/i });
    const user = userEvent.setup();
    await user.click(within(card).getByRole("button", { name: /book tickets/i }));

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        `/events/${event.id}`,
      ),
    );
  });

  it("allows unauthenticated visitors to view event details and prompts login to book", async () => {
    server.use(http.get("*/api/events/public", () => HttpResponse.json([event])));

    renderApp(`/events/${event.id}`);

    expect(
      await screen.findByRole("heading", { name: /rock night/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/madison square garden/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /login to book tickets/i }),
    ).toHaveAttribute("href", "/login");
  });

  it("redirects unauthenticated visitors on /events/:id/book to login", async () => {
    renderApp(`/events/${event.id}/book`);

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/login$/),
    );
  });

  it("shows the event summary and a default total for one ticket", async () => {
    await openDetailsPage();

    expect(screen.getByText(/madison square garden/i)).toBeInTheDocument();
    expect(screen.getByText(/50 seats available/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Tickets")).toHaveValue(1);
    expect(screen.getByText(/total: \$100/i)).toBeInTheDocument();
  });

  it("updates the total when the ticket count changes and prevents exceeding seats", async () => {
    await openDetailsPage();

    fireEvent.change(screen.getByLabelText("Tickets"), {
      target: { value: "3" },
    });

    await waitFor(() =>
      expect(screen.getByText(/total: \$300/i)).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText("Tickets"), {
      target: { value: "60" },
    });

    expect(
      await screen.findByText(/only 50 seats available/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /book tickets/i }),
    ).toBeDisabled();
  });

  it("posts the ticket count, shows confirmation, and updates available seats", async () => {
    let body: { tickets?: number } | null = null;
    let authorization: string | null = null;

    await openDetailsPage();
    server.use(
      http.post("*/api/events/:id/book", async ({ request }) => {
        body = (await request.json()) as { tickets?: number };
        authorization = request.headers.get("Authorization");

        return HttpResponse.json(
          makeBooking({ tickets: body.tickets ?? 1, totalPrice: 200 }),
          { status: 201 },
        );
      }),
    );

    const user = userEvent.setup();
    fireEvent.change(screen.getByLabelText("Tickets"), {
      target: { value: "2" },
    });
    await user.click(screen.getByRole("button", { name: /book tickets/i }));

    await waitFor(() => expect(body).not.toBeNull());
    expect(body!.tickets).toBe(2);
    expect(authorization).toBe("Bearer test-token");

    expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument();
    expect(screen.getByText(/48 seats available/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /view in my bookings/i }),
    ).toHaveAttribute("href", "/bookings");
  });

  it("shows the server error and stays on the page when booking fails", async () => {
    await openDetailsPage();
    server.use(
      http.post("*/api/events/:id/book", () =>
        HttpResponse.json(
          { message: "Not enough seats available" },
          { status: 400 },
        ),
      ),
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /book tickets/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/not enough seats available/i);
    expect(screen.getByTestId("location")).toHaveTextContent(
      `/events/${event.id}`,
    );
  });

  it("shows Event not found when the event does not exist", async () => {
    signInAs();
    server.use(
      http.get("*/api/events/:id", () =>
        HttpResponse.json({ message: "Event not found" }, { status: 404 }),
      ),
    );

    renderApp("/events/missing");

    expect(await screen.findByText(/event not found/i)).toBeInTheDocument();
  });
});
