import request from "supertest";

import { createApp } from "../../app";

/**
 * The tests treat the API as a black box: they only ever go through HTTP.
 * `createApp()` must therefore build the Express app without binding a port.
 */
export const app = createApp();

export function api() {
  return request(app);
}

export interface Credentials {
  name: string;
  email: string;
  password: string;
}

let sequence = 0;

/** Generates an email that is unique across tests and across runs. */
export function uniqueEmail(prefix = "user"): string {
  sequence += 1;
  const nonce = Math.random().toString(36).slice(2, 8);

  return `${prefix}.${Date.now()}.${sequence}.${nonce}@example.com`;
}

export function validUser(overrides: Partial<Credentials> = {}): Credentials {
  return {
    name: "Ada Lovelace",
    email: uniqueEmail(),
    password: "S3cret-pass!",
    ...overrides,
  };
}

/** Registers a user through the public API and returns the credentials used. */
export async function registerUser(overrides: Partial<Credentials> = {}) {
  const credentials = validUser(overrides);
  const response = await api().post("/api/auth/register").send(credentials);

  return { credentials, response };
}

/** Logs a user in through the public API. */
export function loginUser(
  credentials: Pick<Credentials, "email" | "password">,
) {
  return api().post("/api/auth/login").send(credentials);
}
