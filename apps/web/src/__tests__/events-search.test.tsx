import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import { signInAs } from "../test/auth";
import { makeEvent, makeUser } from "../test/fixtures";
import { renderApp } from "../test/render";
import { server } from "../test/server";

/**
 * Search contract
 *
 * The dashboard exposes a filter form with labels:
 *   Name, Venue, Category, From, To, Min price, Max price
 * and a "Search" button. Submitting calls:
 *   GET /api/events/search?name=&venue=&category=&from=&to=&minPrice=&maxPrice=
 * with `Authorization: Bearer <token>`, sending only filled-in filters.
 *
 * Results replace the event grid. No matches shows "No events match your
 * search". "Clear filters" empties the form and reloads GET /api/events.
 */
async function renderDashboard() {
  signInAs(makeUser());
  server.use(http.get("*/api/events", () => HttpResponse.json([makeEvent()])));

  renderApp("/");
  await screen.findByRole("heading", { name: /upcoming events/i });
}

describe("event search and filters", () => {
  it("renders every filter field", async () => {
    await renderDashboard();

    for (const label of [
      "Name",
      "Venue",
      "Category",
      "From",
      "To",
      "Min price",
      "Max price",
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }

    expect(screen.getByRole("button", { name: "Search" })).toBeInTheDocument();
  });

  it("sends only the filled filters with the bearer token", async () => {
    let requestUrl: URL | null = null;
    let authorization: string | null = null;

    await renderDashboard();
    server.use(
      http.get("*/api/events/search", ({ request }) => {
        requestUrl = new URL(request.url);
        authorization = request.headers.get("Authorization");
        return HttpResponse.json([]);
      }),
    );

    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Name"), "rock");
    await user.type(screen.getByLabelText("Venue"), "garden");
    await user.type(screen.getByLabelText("Category"), "concert");
    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "2026-12-20" },
    });
    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "2026-12-31" },
    });
    await user.type(screen.getByLabelText("Min price"), "50");
    await user.type(screen.getByLabelText("Max price"), "200");
    await user.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => expect(requestUrl).not.toBeNull());

    expect(authorization).toBe("Bearer test-token");
    expect(requestUrl!.searchParams.get("name")).toBe("rock");
    expect(requestUrl!.searchParams.get("venue")).toBe("garden");
    expect(requestUrl!.searchParams.get("category")).toBe("concert");
    expect(requestUrl!.searchParams.get("from")).toBe("2026-12-20");
    expect(requestUrl!.searchParams.get("to")).toBe("2026-12-31");
    expect(requestUrl!.searchParams.get("minPrice")).toBe("50");
    expect(requestUrl!.searchParams.get("maxPrice")).toBe("200");
  });

  it("replaces the grid with the search results", async () => {
    await renderDashboard();
    server.use(
      http.get("*/api/events/search", () =>
        HttpResponse.json([
          makeEvent({
            id: "search-1",
            name: "Search Result",
            venue: "Found Venue",
          }),
        ]),
      ),
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Name"), "search");
    await user.click(screen.getByRole("button", { name: "Search" }));

    const card = await screen.findByRole("article", {
      name: /search result/i,
    });
    expect(within(card).getByText("Found Venue")).toBeInTheDocument();
    expect(
      screen.queryByRole("article", { name: /rock night/i }),
    ).not.toBeInTheDocument();
  });

  it("shows an empty state when nothing matches", async () => {
    await renderDashboard();
    server.use(http.get("*/api/events/search", () => HttpResponse.json([])));

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Name"), "nothing");
    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(
      await screen.findByText(/no events match your search/i),
    ).toBeInTheDocument();
  });

  it("clears the filters and reloads all events", async () => {
    let listCalls = 0;
    signInAs();
    server.use(
      http.get("*/api/events", () => {
        listCalls += 1;
        return HttpResponse.json([makeEvent()]);
      }),
      http.get("*/api/events/search", () => HttpResponse.json([])),
    );

    renderApp("/");
    await screen.findByRole("heading", { name: /upcoming events/i });

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Name"), "rock");
    await user.click(screen.getByRole("button", { name: "Search" }));
    await screen.findByText(/no events match your search/i);

    await user.click(screen.getByRole("button", { name: /clear filters/i }));

    await waitFor(() => expect(listCalls).toBe(2));
    expect(screen.getByLabelText("Name")).toHaveValue("");
    expect(
      await screen.findByRole("article", { name: /rock night/i }),
    ).toBeInTheDocument();
  });

  it("shows the server error when the search fails", async () => {
    await renderDashboard();
    server.use(
      http.get("*/api/events/search", () =>
        HttpResponse.json(
          { message: "Unable to search events" },
          { status: 500 },
        ),
      ),
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Name"), "rock");
    await user.click(screen.getByRole("button", { name: "Search" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/unable to search events/i);
  });
});
