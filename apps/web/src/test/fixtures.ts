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
