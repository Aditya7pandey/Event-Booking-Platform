import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import { signInAs } from "../test/auth";
import { makeAdmin, makeEvent, makeUser } from "../test/fixtures";
import type { EventFixture } from "../test/fixtures";
import { renderApp } from "../test/render";
import { server } from "../test/server";

type JsonBody = Partial<EventFixture> & { seats?: number };

interface AdminState {
  events: EventFixture[];
  createBody: JsonBody | null;
  createAuth: string | null;
  updateId: string | null;
  updateBody: JsonBody | null;
  deleteId: string | null;
  addSeatsId: string | null;
  addSeatsBody: { seats?: number } | null;
}

function adminHandlers(initial: EventFixture[] = [makeEvent()]) {
  const state: AdminState = {
    events: [...initial],
    createBody: null,
    createAuth: null,
    updateId: null,
    updateBody: null,
    deleteId: null,
    addSeatsId: null,
    addSeatsBody: null,
  };

  const handlers = [
    http.get("*/api/events/all", () => HttpResponse.json(state.events)),
    http.get("*/api/events", () => HttpResponse.json(state.events)),
    http.get("*/api/events/search", () => HttpResponse.json(state.events)),

    http.post("*/api/events", async ({ request }) => {
      const body = (await request.json()) as JsonBody;
      state.createBody = body;
      state.createAuth = request.headers.get("Authorization");

      const created = makeEvent({
        ...body,
        id: "event-new",
        seatsAvailable: body.seats ?? 50,
      });
      state.events = [created, ...state.events];

      return HttpResponse.json(created, { status: 201 });
    }),

    http.put("*/api/events/:id", async ({ request, params }) => {
      const body = (await request.json()) as JsonBody;
      const id = String(params.id);
      state.updateId = id;
      state.updateBody = body;

      const { seats, ...rest } = body;
      const current = state.events.find((item) => item.id === id)!;
      const updated = {
        ...current,
        ...rest,
        ...(seats !== undefined ? { seatsAvailable: seats } : {}),
      };
      state.events = state.events.map((item) =>
        item.id === id ? updated : item,
      );

      return HttpResponse.json(updated, { status: 200 });
    }),

    http.delete("*/api/events/:id", ({ params }) => {
      const id = String(params.id);
      state.deleteId = id;
      state.events = state.events.filter((item) => item.id !== id);

      return new HttpResponse(null, { status: 204 });
    }),

    http.post("*/api/events/:id/add-seats", async ({ request, params }) => {
      const body = (await request.json()) as { seats?: number };
      const id = String(params.id);
      state.addSeatsId = id;
      state.addSeatsBody = body;

      const current = state.events.find((item) => item.id === id)!;
      const updated = {
        ...current,
        seatsAvailable: current.seatsAvailable + (body.seats ?? 0),
      };
      state.events = state.events.map((item) =>
        item.id === id ? updated : item,
      );

      return HttpResponse.json(updated, { status: 200 });
    }),
  ];

  return { state, handlers };
}

async function openAdmin() {
  const { state, handlers } = adminHandlers();
  signInAs(makeAdmin());
  server.use(...handlers);

  renderApp("/admin");
  await screen.findByRole("heading", { name: /^admin dashboard$/i, level: 1 });

  return state;
}

describe("admin dashboard", () => {
  it("redirects unauthenticated visitors to the login page", async () => {
    renderApp("/admin");

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/login$/),
    );
  });

  it("redirects regular users back to /", async () => {
    signInAs(makeUser());
    server.use(http.get("*/api/events", () => HttpResponse.json([])));

    renderApp("/admin");

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/$/),
    );
    expect(
      screen.queryByRole("heading", { name: /^admin dashboard$/i, level: 1 }),
    ).not.toBeInTheDocument();
  });

  it("shows the event list and Create Event button to admins", async () => {
    await openAdmin();

    expect(
      screen.getByRole("button", { name: /create event/i }),
    ).toBeInTheDocument();

    const card = await screen.findByRole("article", { name: /rock night/i });
    expect(within(card).getByText(/EVT-1/)).toBeInTheDocument();
    expect(
      within(card).getByText(/madison square garden/i),
    ).toBeInTheDocument();
  });

  it("requires create form fields before calling the API", async () => {
    const state = await openAdmin();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /create event/i }));

    const createForm = await screen.findByRole("form", {
      name: /create event/i,
    });
    await user.click(
      within(createForm).getByRole("button", { name: /create event/i }),
    );

    expect(await within(createForm).findByText(/code is required/i)).toBeInTheDocument();
    expect(within(createForm).getByText(/name is required/i)).toBeInTheDocument();
    expect(state.createBody).toBeNull();
  });

  it("creates an event with seats via modal and adds it to the list", async () => {
    const state = await openAdmin();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /create event/i }));
    const createForm = await screen.findByRole("form", {
      name: /create event/i,
    });

    await user.type(within(createForm).getByLabelText("Code"), "EVT-9");
    await user.type(within(createForm).getByLabelText("Name"), "Jazz Night");
    await user.type(within(createForm).getByLabelText("Venue"), "Blue Note");
    await user.type(within(createForm).getByLabelText("Category"), "jazz");
    fireEvent.change(within(createForm).getByLabelText("Date"), {
      target: { value: "2026-12-20" },
    });
    await user.type(within(createForm).getByLabelText(/price/i), "75");
    await user.type(within(createForm).getByLabelText("Seats"), "40");
    await user.click(
      within(createForm).getByRole("button", { name: /create event/i }),
    );

    await waitFor(() => expect(state.createBody).not.toBeNull());
    expect(state.createBody).toMatchObject({
      code: "EVT-9",
      name: "Jazz Night",
      venue: "Blue Note",
      category: "jazz",
      price: 75,
      seats: 40,
    });
    expect(state.createBody).not.toHaveProperty("seatsAvailable");
    expect(state.createAuth).toBe("Bearer test-token");

    expect(
      await screen.findByRole("article", { name: /jazz night/i }),
    ).toBeInTheDocument();
  });

  it("shows the server error when the event code already exists", async () => {
    await openAdmin();
    server.use(
      http.post("*/api/events", () =>
        HttpResponse.json(
          { message: "Event code already exists" },
          { status: 409 },
        ),
      ),
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /create event/i }));
    const createForm = await screen.findByRole("form", {
      name: /create event/i,
    });

    await user.type(within(createForm).getByLabelText("Code"), "EVT-1");
    await user.type(within(createForm).getByLabelText("Name"), "Duplicate");
    await user.type(within(createForm).getByLabelText("Venue"), "Somewhere");
    await user.type(within(createForm).getByLabelText("Category"), "concert");
    fireEvent.change(within(createForm).getByLabelText("Date"), {
      target: { value: "2026-12-20" },
    });
    await user.type(within(createForm).getByLabelText(/price/i), "50");
    await user.type(within(createForm).getByLabelText("Seats"), "10");
    await user.click(
      within(createForm).getByRole("button", { name: /create event/i }),
    );

    const alert = await within(createForm).findByRole("alert");
    expect(alert).toHaveTextContent(/event code already exists/i);
  });

  it("edits an event through the edit modal", async () => {
    const state = await openAdmin();

    const card = await screen.findByRole("article", { name: /rock night/i });
    const user = userEvent.setup();
    await user.click(within(card).getByRole("button", { name: /edit/i }));

    const editForm = await screen.findByRole("form", { name: /edit event/i });
    const nameInput = within(editForm).getByLabelText("Name");
    await user.clear(nameInput);
    await user.type(nameInput, "Jazz Festival");
    await user.click(
      within(editForm).getByRole("button", { name: /save changes/i }),
    );

    await waitFor(() => expect(state.updateBody).not.toBeNull());
    expect(state.updateId).toBe("event-1");
    expect(state.updateBody).toMatchObject({ name: "Jazz Festival" });

    expect(
      await screen.findByRole("article", { name: /jazz festival/i }),
    ).toBeInTheDocument();
  });

  it("asks for confirmation before deleting an event", async () => {
    const state = await openAdmin();

    const card = await screen.findByRole("article", { name: /rock night/i });
    const user = userEvent.setup();
    await user.click(within(card).getByRole("button", { name: /delete/i }));

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: /delete event\?/i }),
    ).toBeInTheDocument();
    expect(state.deleteId).toBeNull();

    await user.click(
      within(dialog).getByRole("button", { name: /delete event/i }),
    );

    await waitFor(() => expect(state.deleteId).toBe("event-1"));
    await waitFor(() =>
      expect(
        screen.queryByRole("article", { name: /rock night/i }),
      ).not.toBeInTheDocument(),
    );
  });

  it("asks for confirmation before adding seats via quick +50 button and custom input", async () => {
    const state = await openAdmin();

    const card = await screen.findByRole("article", { name: /rock night/i });
    const user = userEvent.setup();

    await user.click(within(card).getByRole("button", { name: /\+50 seats/i }));

    const firstDialog = await screen.findByRole("dialog");
    expect(
      within(firstDialog).getByRole("heading", { name: /add seats\?/i }),
    ).toBeInTheDocument();
    expect(within(firstDialog).getByText(/from 50 to 100/i)).toBeInTheDocument();
    expect(state.addSeatsBody).toBeNull();

    // Cancelling leaves seats unchanged
    await user.click(within(firstDialog).getByRole("button", { name: /cancel/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(state.addSeatsBody).toBeNull();

    // Confirming +50 seats calls the API
    await user.click(within(card).getByRole("button", { name: /\+50 seats/i }));
    const confirmDialog = await screen.findByRole("dialog");
    await user.click(
      within(confirmDialog).getByRole("button", { name: /confirm add seats/i }),
    );

    await waitFor(() => expect(state.addSeatsBody).toEqual({ seats: 50 }));
    expect(await screen.findByText(/100 seats available/i)).toBeInTheDocument();

    // Custom seat addition also asks for confirmation
    await user.type(within(card).getByLabelText(/additional seats/i), "25");
    await user.click(
      within(card).getByRole("button", { name: /^add seats$/i }),
    );

    const customDialog = await screen.findByRole("dialog");
    expect(
      within(customDialog).getByText(/from 100 to 125/i),
    ).toBeInTheDocument();
    await user.click(
      within(customDialog).getByRole("button", { name: /confirm add seats/i }),
    );

    await waitFor(() => expect(state.addSeatsBody).toEqual({ seats: 25 }));
    expect(await screen.findByText(/125 seats available/i)).toBeInTheDocument();
  });

  it("hides My Bookings and Book Tickets actions from admins", async () => {
    signInAs(makeAdmin());
    server.use(
      http.get("*/api/events", () => HttpResponse.json([makeEvent()])),
      http.get("*/api/events/all", () => HttpResponse.json([makeEvent()])),
    );

    renderApp("/events");
    await screen.findByRole("article", { name: /rock night/i });
    expect(
      screen.queryByRole("link", { name: /my bookings/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /book tickets/i }),
    ).not.toBeInTheDocument();
  });

  it("redirects admins away from /bookings to /admin", async () => {
    signInAs(makeAdmin());
    server.use(http.get("*/api/events/all", () => HttpResponse.json([])));

    renderApp("/bookings");
    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/admin$/),
    );
  });

  it("redirects admins away from /events/:id/book to /admin", async () => {
    signInAs(makeAdmin());
    server.use(http.get("*/api/events/all", () => HttpResponse.json([])));

    renderApp("/events/event-1/book");
    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/admin$/),
    );
  });

  it("filters admin events by status tab and search query", async () => {
    const { handlers } = adminHandlers([
      makeEvent({
        id: "ev-on-sale",
        code: "EVT-10",
        name: "Product Expo",
        venue: "Pier 27",
        seatsAvailable: 80,
      }),
      makeEvent({
        id: "ev-sold-out",
        code: "EVT-11",
        name: "Sold Out Gala",
        venue: "City Hall",
        seatsAvailable: 0,
      }),
    ]);
    signInAs(makeAdmin());
    server.use(...handlers);

    const user = userEvent.setup();
    renderApp("/admin");

    expect(
      await screen.findByRole("article", { name: /product expo/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("article", { name: /sold out gala/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /^sold out$/i }));
    expect(
      screen.queryByRole("article", { name: /product expo/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("article", { name: /sold out gala/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /^all/i }));
    await user.type(screen.getByLabelText(/search admin events/i), "Pier 27");
    expect(
      screen.getByRole("article", { name: /product expo/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("article", { name: /sold out gala/i }),
    ).not.toBeInTheDocument();
  });
});
