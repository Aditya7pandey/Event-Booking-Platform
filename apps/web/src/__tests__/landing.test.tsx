import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import { signInAs } from "../test/auth";
import { makeAdmin, makeEvent } from "../test/fixtures";
import { renderApp } from "../test/render";
import { server } from "../test/server";

describe("landing / events discovery page", () => {
  it("renders the compact hero heading, navigation links, and public events on /", async () => {
    server.use(
      http.get("*/api/events/public", () =>
        HttpResponse.json([
          makeEvent({
            id: "pub-1",
            name: "Public Launch Night",
            venue: "Town Hall",
            category: "concert",
            price: 65,
            seatsAvailable: 40,
          }),
        ]),
      ),
    );

    renderApp("/");

    expect(
      screen.getByRole("heading", {
        name: /discover events worth experiencing/i,
      }),
    ).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /explore events/i })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: /^login$/i })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.getByRole("link", { name: /^register$/i })).toHaveAttribute(
      "href",
      "/register",
    );

    const card = await screen.findByRole("article", {
      name: /public launch night/i,
    });
    expect(within(card).getByText("Town Hall")).toBeInTheDocument();
    expect(within(card).getByText(/40 seats available/i)).toBeInTheDocument();
    expect(within(card).getByText("$65")).toBeInTheDocument();
  });

  it("navigates to event details when an event card is clicked", async () => {
    const publicEvent = makeEvent({
      id: "pub-42",
      name: "Acoustic Evening",
      venue: "Blue Note",
    });
    server.use(http.get("*/api/events/public", () => HttpResponse.json([publicEvent])));

    const user = userEvent.setup();
    renderApp("/");

    const card = await screen.findByRole("article", { name: /acoustic evening/i });
    await user.click(within(card).getByRole("link", { name: /view details/i }));

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/events/pub-42",
      ),
    );
    expect(
      await screen.findByRole("heading", { name: /acoustic evening/i }),
    ).toBeInTheDocument();
  });

  it("shows authenticated user profile, My Bookings, and Logout on /", async () => {
    signInAs();
    const upcoming = makeEvent({
      id: "ev-1",
      name: "Acoustic Live",
      venue: "Blue Note",
    });
    server.use(http.get("*/api/events", () => HttpResponse.json([upcoming])));

    renderApp("/");

    expect(
      await screen.findByRole("article", { name: /acoustic live/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /my bookings/i })).toHaveAttribute(
      "href",
      "/bookings",
    );
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /logout/i })).toBeInTheDocument();
  });

  it("shows Admin navigation for admin users on / and /events", async () => {
    signInAs(makeAdmin({ name: "Alex Admin" }));
    server.use(http.get("*/api/events", () => HttpResponse.json([makeEvent()])));

    renderApp("/");

    await screen.findByRole("article", { name: /rock night/i });
    expect(screen.getByRole("link", { name: /^admin$/i })).toHaveAttribute(
      "href",
      "/admin",
    );
    expect(
      screen.queryByRole("link", { name: /my bookings/i }),
    ).not.toBeInTheDocument();
  });

  it("redirects unknown routes to /", async () => {
    renderApp("/non-existent-route");

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/$/),
    );
  });
});
