import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, delay, http } from "msw";
import { describe, expect, it } from "vitest";

import { signInAs } from "../test/auth";
import {
  futureDate,
  makeAdmin,
  makeEvent,
  makeUser,
  pastDate,
} from "../test/fixtures";
import { renderApp } from "../test/render";
import { server } from "../test/server";

describe("events discovery dashboard", () => {
  it("loads public upcoming events on /events when unauthenticated", async () => {
    server.use(
      http.get("*/api/events/public", () =>
        HttpResponse.json([
          makeEvent({
            name: "Open Showcase",
            venue: "City Arena",
            category: "concert",
          }),
        ]),
      ),
    );

    renderApp("/events");

    const card = await screen.findByRole("article", { name: /open showcase/i });
    expect(within(card).getByText("City Arena")).toBeInTheDocument();
    expect(
      within(card).getByRole("button", { name: /book tickets/i }),
    ).toBeEnabled();
  });

  it("renders upcoming events with details and an enabled Book Tickets button", async () => {
    signInAs();
    server.use(
      http.get("*/api/events", () =>
        HttpResponse.json([
          makeEvent({
            name: "Rock Night",
            venue: "Madison Square Garden",
            category: "concert",
          }),
        ]),
      ),
    );

    renderApp("/events");

    expect(
      await screen.findByRole("heading", { name: /upcoming events/i }),
    ).toBeInTheDocument();

    const card = await screen.findByRole("article", { name: /rock night/i });
    expect(within(card).getByText("Madison Square Garden")).toBeInTheDocument();
    expect(within(card).getByText(/concert/i)).toBeInTheDocument();
    expect(
      within(card).getByRole("button", { name: /book tickets/i }),
    ).toBeEnabled();
    expect(
      screen.getByRole("link", { name: /my bookings/i }),
    ).toBeInTheDocument();
  });

  it("sends the stored token when loading events", async () => {
    let authorization: string | null = null;
    signInAs(makeUser(), "dashboard-token");
    server.use(
      http.get("*/api/events", ({ request }) => {
        authorization = request.headers.get("Authorization");
        return HttpResponse.json([makeEvent()]);
      }),
    );

    renderApp("/events");
    await screen.findByRole("article", { name: /rock night/i });

    expect(authorization).toBe("Bearer dashboard-token");
  });

  it("shows a loading state while events are pending", async () => {
    signInAs();
    server.use(
      http.get("*/api/events", async () => {
        await delay(100);
        return HttpResponse.json([]);
      }),
    );

    renderApp("/events");

    expect(screen.getByText(/loading events/i)).toBeInTheDocument();

    await waitFor(() =>
      expect(screen.getByText(/no upcoming events/i)).toBeInTheDocument(),
    );
  });

  it("shows the server error when events cannot be loaded", async () => {
    signInAs();
    server.use(
      http.get("*/api/events", () =>
        HttpResponse.json(
          { message: "Unable to retrieve events" },
          { status: 500 },
        ),
      ),
    );

    renderApp("/events");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/unable to retrieve events/i);
  });

  it("shows an empty state when there are no upcoming events", async () => {
    signInAs();
    server.use(http.get("*/api/events", () => HttpResponse.json([])));

    renderApp("/events");

    expect(await screen.findByText(/no upcoming events/i)).toBeInTheDocument();
  });

  it("disables Book Tickets and shows Sold out when no seats remain", async () => {
    signInAs();
    server.use(
      http.get("*/api/events", () =>
        HttpResponse.json([
          makeEvent({ name: "Sold Out Show", seatsAvailable: 0 }),
        ]),
      ),
    );

    renderApp("/events");

    const card = await screen.findByRole("article", { name: /sold out show/i });
    expect(
      within(card).getByRole("heading", { name: /sold out show/i }),
    ).toBeInTheDocument();
    expect(within(card).getByText(/^sold out$/i)).toBeInTheDocument();
    expect(
      within(card).getByRole("button", { name: /book tickets/i }),
    ).toBeDisabled();
  });

  it("disables Book Tickets and says Started when the event date has passed", async () => {
    signInAs();
    server.use(
      http.get("*/api/events", () =>
        HttpResponse.json([
          makeEvent({ name: "Past Show", date: pastDate(1) }),
        ]),
      ),
    );

    renderApp("/events");

    const card = await screen.findByRole("article", { name: /past show/i });
    expect(within(card).getByText(/^started$/i)).toBeInTheDocument();
    expect(
      within(card).getByRole("button", { name: /book tickets/i }),
    ).toBeDisabled();
  });

  it("keeps upcoming events bookable", async () => {
    signInAs();
    server.use(
      http.get("*/api/events", () =>
        HttpResponse.json([makeEvent({ date: futureDate(2) })]),
      ),
    );

    renderApp("/events");

    const card = await screen.findByRole("article", { name: /rock night/i });
    expect(within(card).queryByText(/^sold out$/i)).not.toBeInTheDocument();
    expect(within(card).queryByText(/^started$/i)).not.toBeInTheDocument();
    expect(
      within(card).getByRole("button", { name: /book tickets/i }),
    ).toBeEnabled();
  });

  it("shows the Admin navigation only to admins", async () => {
    signInAs(makeAdmin());
    server.use(http.get("*/api/events", () => HttpResponse.json([])));

    renderApp("/events");

    expect(
      await screen.findByRole("link", { name: /^admin$/i }),
    ).toBeInTheDocument();
  });

  it("hides the Admin navigation from regular users", async () => {
    signInAs(makeUser());
    server.use(http.get("*/api/events", () => HttpResponse.json([])));

    renderApp("/events");
    await screen.findByRole("heading", { name: /upcoming events/i });

    expect(
      screen.queryByRole("link", { name: /^admin$/i }),
    ).not.toBeInTheDocument();
  });

  it("logs out, clears the session and returns to login", async () => {
    signInAs();
    server.use(http.get("*/api/events", () => HttpResponse.json([])));

    const user = userEvent.setup();
    renderApp("/events");

    await screen.findByRole("heading", { name: /upcoming events/i });
    await user.click(screen.getByRole("button", { name: /logout/i }));

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/login$/),
    );
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
  });
});
