import { makeUser, type UserFixture } from "./fixtures";

export const TOKEN_KEY = "token";
export const USER_KEY = "user";

/** Simulates an already-authenticated session for protected-page tests. */
export function signInAs(
  user: UserFixture = makeUser(),
  token = "test-token",
): UserFixture {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));

  return user;
}
