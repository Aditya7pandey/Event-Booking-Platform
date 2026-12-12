import { describe, expect, it } from "vitest";

import {
  api,
  loginUser,
  registerUser,
  uniqueEmail,
  validUser,
} from "./helpers/api";

/**
 * Contract exercised by these tests
 *
 * POST /api/auth/register
 *   body: { name, email, password }
 *   201: { token, user: { id, name, email, role } }
 *   400: missing/invalid fields
 *   409: email already registered
 *
 * POST /api/auth/login
 *   body: { email, password }
 *   200: { token, user: { id, name, email, role } }
 *   401: wrong password or unknown email
 *
 * Tokens are JWTs sent by clients as `Authorization: Bearer <token>`.
 * Passwords must never appear in any response.
 */

const isJwt = (value: unknown) =>
  typeof value === "string" && value.split(".").length === 3;

describe("POST /api/auth/register", () => {
  it("registers a new user and returns a token", async () => {
    const { credentials, response } = await registerUser();

    expect(response.status).toBe(201);
    expect(isJwt(response.body.token)).toBe(true);
    expect(response.body.user).toMatchObject({
      name: credentials.name,
      email: credentials.email,
      role: "user",
    });
    expect(response.body.user.id).toEqual(expect.any(String));
  });

  it("never returns the password", async () => {
    const { credentials, response } = await registerUser();

    expect(response.status).toBe(201);
    expect(response.body.user.password).toBeUndefined();
    expect(JSON.stringify(response.body)).not.toContain(credentials.password);
  });

  it("ignores a client-supplied role so users cannot self-promote", async () => {
    const { credentials } = await registerUser();
    const response = await api()
      .post("/api/auth/register")
      .send({
        ...validUser({ email: uniqueEmail("promote") }),
        role: "admin",
      });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe("user");
    expect(response.body.user.email).not.toBe(credentials.email);
  });

  it("rejects an email that is already registered", async () => {
    const { credentials, response: first } = await registerUser();
    expect(first.status).toBe(201);

    const second = await api()
      .post("/api/auth/register")
      .send({
        ...credentials,
        name: "Someone Else",
      });

    expect(second.status).toBe(409);
    expect(second.body.message).toEqual(expect.any(String));
  });

  it.each(["name", "email", "password"] as const)(
    "rejects a registration without %s",
    async (field) => {
      const payload: Record<string, string> = { ...validUser() };
      delete payload[field];

      const response = await api().post("/api/auth/register").send(payload);

      expect(response.status).toBe(400);
      expect(response.body.message).toEqual(expect.any(String));
    },
  );

  it("rejects an empty body", async () => {
    const response = await api().post("/api/auth/register").send({});

    expect(response.status).toBe(400);
    expect(response.body.message).toEqual(expect.any(String));
  });

  it("rejects a malformed email address", async () => {
    const { response } = await registerUser({ email: "not-an-email" });

    expect(response.status).toBe(400);
    expect(response.body.message).toEqual(expect.any(String));
  });
});

describe("POST /api/auth/login", () => {
  it("logs in a registered user with the correct password", async () => {
    const { credentials, response: registration } = await registerUser();
    expect(registration.status).toBe(201);

    const response = await loginUser(credentials);

    expect(response.status).toBe(200);
    expect(isJwt(response.body.token)).toBe(true);
    expect(response.body.user).toMatchObject({
      id: registration.body.user.id,
      name: credentials.name,
      email: credentials.email,
      role: "user",
    });
    expect(response.body.user.password).toBeUndefined();
  });

  it("rejects the wrong password", async () => {
    const { credentials } = await registerUser();

    const response = await loginUser({
      email: credentials.email,
      password: "definitely-the-wrong-password",
    });

    expect(response.status).toBe(401);
    expect(response.body.message).toEqual(expect.any(String));
    expect(response.body.token).toBeUndefined();
  });

  it("rejects an email that is not registered", async () => {
    const response = await loginUser({
      email: uniqueEmail("ghost"),
      password: "S3cret-pass!",
    });

    expect(response.status).toBe(401);
    expect(response.body.message).toEqual(expect.any(String));
    expect(response.body.token).toBeUndefined();
  });

  it.each(["email", "password"] as const)(
    "rejects a login without %s",
    async (field) => {
      const { credentials } = await registerUser();
      const payload: Record<string, string> = { ...credentials };
      delete payload[field];

      const response = await api().post("/api/auth/login").send(payload);

      expect(response.status).toBe(400);
      expect(response.body.message).toEqual(expect.any(String));
    },
  );
});
