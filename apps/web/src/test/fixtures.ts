export interface UserFixture {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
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
