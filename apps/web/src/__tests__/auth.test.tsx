import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";

import { TOKEN_KEY, USER_KEY } from "../test/auth";
import { makeUser } from "../test/fixtures";
import { renderApp } from "../test/render";
import { server } from "../test/server";

/**
 * Auth page contract
 *
 * /register: Name, Email, Password fields; "Create account" button
 * /login:    Email, Password fields; "Sign in" button
 *
 * - Invalid submits show inline, accessible errors and make no request.
 * - Success stores `token` and `user` in localStorage and navigates to "/".
 * - API errors are shown in an element with role="alert".
 * - The two pages link to each other.
 */
describe("register page", () => {
  it("renders the registration form", () => {
    renderApp("/register");

    expect(
      screen.getByRole("heading", { name: /create account/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "type",
      "password",
    );
    expect(
      screen.getByRole("button", { name: "Create account" }),
    ).toBeInTheDocument();
  });

  it("shows required errors and sends nothing when submitted empty", async () => {
    const request = vi.fn();
    server.use(
      http.post("*/api/auth/register", () => {
        request();
        return HttpResponse.json({}, { status: 201 });
      }),
    );

    const user = userEvent.setup();
    renderApp("/register");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText(/name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  it("rejects a malformed email without calling the API", async () => {
    const request = vi.fn();
    server.use(
      http.post("*/api/auth/register", () => {
        request();
        return HttpResponse.json({}, { status: 201 });
      }),
    );

    const user = userEvent.setup();
    renderApp("/register");

    await user.type(screen.getByLabelText("Name"), "Grace Hopper");
    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText(/valid email/i)).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  it("registers, stores the session and navigates home", async () => {
    let received: unknown;
    server.use(
      http.post("*/api/auth/register", async ({ request }) => {
        received = await request.json();
        return HttpResponse.json(
          {
            token: "register-token",
            user: makeUser({
              name: "Grace Hopper",
              email: "grace@example.com",
            }),
          },
          { status: 201 },
        );
      }),
    );

    const user = userEvent.setup();
    renderApp("/register");

    await user.type(screen.getByLabelText("Name"), "Grace Hopper");
    await user.type(screen.getByLabelText("Email"), "grace@example.com");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/$/),
    );
    expect(received).toEqual({
      name: "Grace Hopper",
      email: "grace@example.com",
      password: "secret123",
    });
    expect(localStorage.getItem(TOKEN_KEY)).toBe("register-token");
    expect(JSON.parse(localStorage.getItem(USER_KEY) ?? "null")).toMatchObject({
      name: "Grace Hopper",
      email: "grace@example.com",
    });
  });

  it("shows the server error when the email is already registered", async () => {
    server.use(
      http.post("*/api/auth/register", () =>
        HttpResponse.json({ message: "User already exists" }, { status: 409 }),
      ),
    );

    const user = userEvent.setup();
    renderApp("/register");

    await user.type(screen.getByLabelText("Name"), "Grace Hopper");
    await user.type(screen.getByLabelText("Email"), "grace@example.com");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/already exists/i);
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/register$/);
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it("links to the login page", async () => {
    const user = userEvent.setup();
    renderApp("/register");

    await user.click(screen.getByRole("link", { name: /sign in/i }));

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/login$/),
    );
  });
});

describe("login page", () => {
  it("renders the login form", () => {
    renderApp("/login");

    expect(
      screen.getByRole("heading", { name: /sign in/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "type",
      "password",
    );
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("shows required errors and sends nothing when submitted empty", async () => {
    const request = vi.fn();
    server.use(
      http.post("*/api/auth/login", () => {
        request();
        return HttpResponse.json({}, { status: 200 });
      }),
    );

    const user = userEvent.setup();
    renderApp("/login");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText(/email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  it("logs in, stores the session and navigates home", async () => {
    let received: unknown;
    server.use(
      http.post("*/api/auth/login", async ({ request }) => {
        received = await request.json();
        return HttpResponse.json(
          {
            token: "login-token",
            user: makeUser({ email: "ada@example.com" }),
          },
          { status: 200 },
        );
      }),
    );

    const user = userEvent.setup();
    renderApp("/login");

    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/$/),
    );
    expect(received).toEqual({
      email: "ada@example.com",
      password: "secret123",
    });
    expect(localStorage.getItem(TOKEN_KEY)).toBe("login-token");
    expect(JSON.parse(localStorage.getItem(USER_KEY) ?? "null")).toMatchObject({
      email: "ada@example.com",
    });
  });

  it("shows the server error for invalid credentials", async () => {
    server.use(
      http.post("*/api/auth/login", () =>
        HttpResponse.json(
          { message: "Invalid password or user email" },
          { status: 401 },
        ),
      ),
    );

    const user = userEvent.setup();
    renderApp("/login");

    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/invalid/i);
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/login$/);
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it("links to the registration page", async () => {
    const user = userEvent.setup();
    renderApp("/login");

    await user.click(screen.getByRole("link", { name: /create an account/i }));

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/register$/),
    );
  });
});
