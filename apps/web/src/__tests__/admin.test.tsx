import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import { signInAs } from "../test/auth";
import { makeAdmin, makeEvent, makeUser } from "../test/fixtures";
import type { EventFixture } from "../test/fixtures";
import { renderApp } from "../test/render";
import { server } from "../test/server";

/**
 * Admin contract
 *
 * - /admin is protected and admin-only: a signed-out visitor goes to /login,
 *   a regular user is redirected to /, an admin sees the page (h1 "Admin").
 * - "Create event" form (accessible name "Create event") has Code, Name,
 *   Venue, Category, Date, Price and Seats fields and POSTs to /api/events
 *   with `seats` (never `seatsAvailable`). Missing fields show inline
 *   "<Field> is required" errors and make no request.
 * - "All events" lists GET /api/events as articles named after the event,
 *   each with "Edit", "Delete", an "Additional seats" input and "Add seats".
 * - Edit opens a form (accessible name "Edit event") whose "Save changes"
 *   button PUTs /api/events/:id; the updated name shows in the list.
 * - Delete sends DELETE /api/events/:id and removes the card.
 * - "Add seats" POSTs { seats } to /api/events/:id/add-seats and the card's
 *   available seat count increases.
 */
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
  await screen.findByRole("heading", { name: /^admin$/i, level: 1 });

  return state;
}

describe("admin page", () => {
  it("redirects unauthenticated visitors to the login page", async () => {
    renderApp("/admin");

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/login$/),
    );
  });

  it("redirects regular users back to the events dashboard", async () => {
    signInAs(makeUser());
    server.use(http.get("*/api/events", () => HttpResponse.json([])));

    renderApp("/admin");

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/$/),
    );
    expect(
      screen.queryByRole("heading", { name: /^admin$/i, level: 1 }),
    ).not.toBeInTheDocument();
  });

  it("shows the create form and the event list to admins", async () => {
    await openAdmin();

    const createForm = screen.getByRole("form", { name: /create event/i });
    for (const label of [
      "Code",
      "Name",
      "Venue",
      "Category",
      "Date",
      "Price",
      "Seats",
    ]) {
      expect(within(createForm).getByLabelText(label)).toBeInTheDocument();
    }

    const card = await screen.findByRole("article", { name: /rock night/i });
    expect(within(card).getByText(/EVT-1/)).toBeInTheDocument();
    expect(
      within(card).getByText(/madison square garden/i),
    ).toBeInTheDocument();
  });

  it("requires the create fields before calling the API", async () => {
    const state = await openAdmin();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /create event/i }));

    expect(await screen.findByText(/code is required/i)).toBeInTheDocument();
    expect(screen.getByText(/name is required/i)).toBeInTheDocument();
    expect(state.createBody).toBeNull();
  });

  it("creates an event with seats and adds it to the list", async () => {
    const state = await openAdmin();

    const createForm = screen.getByRole("form", { name: /create event/i });
    const user = userEvent.setup();

    await user.type(within(createForm).getByLabelText("Code"), "EVT-9");
    await user.type(within(createForm).getByLabelText("Name"), "Jazz Night");
    await user.type(within(createForm).getByLabelText("Venue"), "Blue Note");
    await user.type(within(createForm).getByLabelText("Category"), "jazz");
    fireEvent.change(within(createForm).getByLabelText("Date"), {
      target: { value: "2026-12-20" },
    });
    await user.type(within(createForm).getByLabelText("Price"), "75");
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

    const createForm = screen.getByRole("form", { name: /create event/i });
    const user = userEvent.setup();

    await user.type(within(createForm).getByLabelText("Code"), "EVT-1");
    await user.type(within(createForm).getByLabelText("Name"), "Duplicate");
    await user.type(within(createForm).getByLabelText("Venue"), "Somewhere");
    await user.type(within(createForm).getByLabelText("Category"), "concert");
    fireEvent.change(within(createForm).getByLabelText("Date"), {
      target: { value: "2026-12-20" },
    });
    await user.type(within(createForm).getByLabelText("Price"), "50");
    await user.type(within(createForm).getByLabelText("Seats"), "10");
    await user.click(
      within(createForm).getByRole("button", { name: /create event/i }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/event code already exists/i);
  });

  it("edits an event through the edit form", async () => {
    const state = await openAdmin();

    const card = await screen.findByRole("article", { name: /rock night/i });
    const user = userEvent.setup();
    await user.click(within(card).getByRole("button", { name: /edit/i }));

    const editForm = screen.getByRole("form", { name: /edit event/i });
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

  it("deletes an event from the list", async () => {
    const state = await openAdmin();

    const card = await screen.findByRole("article", { name: /rock night/i });
    const user = userEvent.setup();
    await user.click(within(card).getByRole("button", { name: /delete/i }));

    await waitFor(() => expect(state.deleteId).toBe("event-1"));
    await waitFor(() =>
      expect(
        screen.queryByRole("article", { name: /rock night/i }),
      ).not.toBeInTheDocument(),
    );
  });

  it("adds seats to an event", async () => {
    const state = await openAdmin();

    const card = await screen.findByRole("article", { name: /rock night/i });
    const user = userEvent.setup();
    await user.type(within(card).getByLabelText(/additional seats/i), "25");
    await user.click(within(card).getByRole("button", { name: /add seats/i }));

    await waitFor(() => expect(state.addSeatsBody).not.toBeNull());
    expect(state.addSeatsId).toBe("event-1");
    expect(state.addSeatsBody).toEqual({ seats: 25 });

    expect(await screen.findByText(/75 seats available/i)).toBeInTheDocument();
  });
});
