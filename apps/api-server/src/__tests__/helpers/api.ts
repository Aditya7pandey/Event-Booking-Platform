import request from "supertest";

import { createApp } from "../../app";
import { prisma } from "./db";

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

/** Registers a normal user and returns the token from registration. */
export async function registerRegularUser(
  overrides: Partial<Credentials> = {},
) {
  const { credentials, response } = await registerUser(overrides);

  if (response.status !== 201) {
    throw new Error(
      `Could not register user: ${response.status} ${JSON.stringify(response.body)}`,
    );
  }

  return {
    credentials,
    token: response.body.token as string,
    user: response.body.user,
  };
}

/**
 * Admins are not creatable through the public API (registration always makes a
 * USER). Register normally, promote with Prisma, then log in again so the new
 * JWT carries the ADMIN role.
 */
export async function registerAdmin(overrides: Partial<Credentials> = {}) {
  const { credentials, response } = await registerUser({
    email: uniqueEmail("admin"),
    ...overrides,
  });

  if (response.status !== 201) {
    throw new Error(
      `Could not register admin: ${response.status} ${JSON.stringify(response.body)}`,
    );
  }

  await prisma.user.update({
    where: { email: credentials.email },
    data: { role: "ADMIN" },
  });

  const login = await loginUser(credentials);

  if (login.status !== 200) {
    throw new Error(
      `Could not log in admin: ${login.status} ${JSON.stringify(login.body)}`,
    );
  }

  return {
    credentials,
    token: login.body.token as string,
    user: login.body.user,
  };
}

export interface EventPayload {
  code: string;
  name: string;
  venue: string;
  category: string;
  date: string;
  price: number;
  seats: number;
}

let eventSequence = 0;

/** Generates an event code that is unique across tests and runs. */
export function uniqueEventCode(prefix = "EVT"): string {
  eventSequence += 1;
  const nonce = Math.random().toString(36).slice(2, 8);

  return `${prefix}-${Date.now()}-${eventSequence}-${nonce}`;
}

/** ISO timestamp `days` in the future (accepts fractions for tight ranges). */
export function futureDate(days = 7): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

/** ISO timestamp `days` in the past. */
export function pastDate(days = 2): string {
  return futureDate(-days);
}

export function validEvent(
  overrides: Partial<EventPayload> = {},
): EventPayload {
  return {
    code: uniqueEventCode(),
    name: "Rock Night",
    venue: "Madison Square Garden",
    category: "concert",
    date: futureDate(),
    price: 100,
    seats: 50,
    ...overrides,
  };
}

export function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

export async function createEvent(
  token: string,
  overrides: Partial<EventPayload> = {},
) {
  const payload = validEvent(overrides);
  const response = await api()
    .post("/api/events")
    .set(authHeader(token))
    .send(payload);

  return { payload, response };
}

export function updateEvent(
  token: string,
  id: string,
  changes: Partial<EventPayload>,
) {
  return api().put(`/api/events/${id}`).set(authHeader(token)).send(changes);
}

export function deleteEvent(token: string, id: string) {
  return api().delete(`/api/events/${id}`).set(authHeader(token));
}

export function addSeats(token: string, id: string, seats: unknown) {
  return api()
    .post(`/api/events/${id}/add-seats`)
    .set(authHeader(token))
    .send({ seats });
}

export function bookEvent(token: string, eventId: string, tickets: unknown) {
  return api()
    .post(`/api/events/${eventId}/book`)
    .set(authHeader(token))
    .send({ tickets });
}

export function myBookings(token: string) {
  return api().get("/api/bookings/me").set(authHeader(token));
}

export function cancelBooking(token: string, bookingId: string) {
  return api().post(`/api/bookings/${bookingId}/cancel`).set(authHeader(token));
}

export function listEvents(token: string) {
  return api().get("/api/events").set(authHeader(token));
}

export interface EventSearchQuery {
  name?: string;
  venue?: string;
  category?: string;
  from?: string;
  to?: string;
  minPrice?: number;
  maxPrice?: number;
}

export function searchEvents(token: string, query: EventSearchQuery = {}) {
  return api().get("/api/events/search").query(query).set(authHeader(token));
}

/** Finds an event in the authenticated upcoming-events list. */
export async function getEvent(token: string, id: string) {
  const response = await listEvents(token);
  const event = Array.isArray(response.body)
    ? response.body.find((item: { id: string }) => item.id === id)
    : undefined;

  return { response, event };
}

/**
 * Returns the human-readable error from either error shape the app uses
 * (`{ message }` in controllers, `{ error }` in middleware).
 */
export function errorText(body: unknown): string | undefined {
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;

    if (typeof record.message === "string") {
      return record.message;
    }

    if (typeof record.error === "string") {
      return record.error;
    }
  }

  return undefined;
}
