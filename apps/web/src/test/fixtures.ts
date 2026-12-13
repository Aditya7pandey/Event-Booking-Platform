export interface UserFixture {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
}

export interface EventFixture {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  date: string;
  price: number;
  seatsAvailable: number;
}

export function makeUser(overrides: Partial<UserFixture> = {}): UserFixture {
  return {
    id: "user-1",
    name: "Ada Lovelace",
    email: "ada@example.com",
    role: "user",
    ...overrides,
  };
}

export function makeAdmin(overrides: Partial<UserFixture> = {}): UserFixture {
  return makeUser({ id: "admin-1", role: "admin", ...overrides });
}

function shiftDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function futureDate(days = 7): string {
  return shiftDays(days);
}

export function pastDate(days = 1): string {
  return shiftDays(-days);
}

export function makeEvent(overrides: Partial<EventFixture> = {}): EventFixture {
  return {
    id: "event-1",
    code: "EVT-1",
    name: "Rock Night",
    venue: "Madison Square Garden",
    category: "concert",
    date: futureDate(7),
    price: 100,
    seatsAvailable: 50,
    ...overrides,
  };
}

export interface BookingFixture {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  status: "confirmed" | "cancelled";
  bookedAt: string;
  event: EventFixture;
}

export function makeBooking(
  overrides: Partial<BookingFixture> = {},
): BookingFixture {
  const event = overrides.event ?? makeEvent();

  return {
    id: "booking-1",
    userId: "user-1",
    eventId: event.id,
    tickets: 2,
    totalPrice: 200,
    status: "confirmed",
    bookedAt: new Date().toISOString(),
    ...overrides,
    event,
  };
}
