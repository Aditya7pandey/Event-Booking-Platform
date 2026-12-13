import { useAuthStore } from "../store/authStore";
import { makeUser, type UserFixture } from "./fixtures";

export const TOKEN_KEY = "token";
export const USER_KEY = "user";

/**
 * Simulates an already-authenticated session for protected-page tests.
 * Zustand keeps its own copy, so updating only localStorage is not enough.
 */
export function signInAs(
  user: UserFixture = makeUser(),
  token = "test-token",
): UserFixture {
  useAuthStore.getState().setSession(token, user);

  return user;
}
