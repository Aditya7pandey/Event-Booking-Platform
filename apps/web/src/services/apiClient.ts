import axios from "axios";
import { useAuthStore } from "../store/authStore";
import { toast } from "../store/toastStore";
import type {
  AuthResponse,
  BookingItem,
  CreateEventPayload,
  EventItem,
  EventSearchFilters,
  UpdateEventPayload,
} from "../types/api";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token || localStorage.getItem("token");
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const requestUrl = error.config?.url || "";
      const isAuthAttempt =
        requestUrl.includes("/api/auth/login") ||
        requestUrl.includes("/api/auth/register");
      if (!isAuthAttempt && useAuthStore.getState().token) {
        useAuthStore.getState().clearSession();
        toast.error("Your session has expired. Please log in again.");
      }
    }
    return Promise.reject(error);
  },
);

/**
 * Extract human-readable error messages from both backend error formats
 * (`{ message }` from controllers and `{ error }` from middlewares), with
 * sensible fallbacks for 401, 403, 404, and 500 HTTP responses.
 */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string; error?: string }>(error)) {
    const data = error.response?.data;
    if (data?.message) return data.message;
    if (data?.error) return data.error;

    const status = error.response?.status;
    if (status === 401) return "Authentication required. Please log in.";
    if (status === 403) return "You do not have permission to perform this action.";
    if (status === 404) return "Requested resource was not found.";
    if (status && status >= 500) return "A server error occurred. Please try again.";
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export const authApi = {
  async login(payload: { email: string; password: string }): Promise<AuthResponse> {
    const { data } = await api.post<AuthResponse>("/api/auth/login", payload);
    return data;
  },
  async register(payload: {
    name: string;
    email: string;
    password: string;
  }): Promise<AuthResponse> {
    const { data } = await api.post<AuthResponse>("/api/auth/register", payload);
    return data;
  },
};

export const eventsApi = {
  async listPublic(): Promise<EventItem[]> {
    const { data } = await api.get<EventItem[]>("/api/events/public");
    return data;
  },
  async listUpcoming(): Promise<EventItem[]> {
    const { data } = await api.get<EventItem[]>("/api/events");
    return data;
  },
  async listAllAdmin(): Promise<EventItem[]> {
    const { data } = await api.get<EventItem[]>("/api/events/all");
    return data;
  },
  async getById(id: string): Promise<EventItem> {
    const { data } = await api.get<EventItem>(`/api/events/${id}`);
    return data;
  },
  async search(filters: EventSearchFilters): Promise<EventItem[]> {
    const params = new URLSearchParams();
    if (filters.name?.trim()) params.set("name", filters.name.trim());
    if (filters.venue?.trim()) params.set("venue", filters.venue.trim());
    if (filters.category?.trim()) params.set("category", filters.category.trim());
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
    if (filters.minPrice !== undefined && filters.minPrice !== "") {
      params.set("minPrice", filters.minPrice);
    }
    if (filters.maxPrice !== undefined && filters.maxPrice !== "") {
      params.set("maxPrice", filters.maxPrice);
    }

    const query = params.toString();
    const { data } = await api.get<EventItem[]>(
      query ? `/api/events/search?${query}` : "/api/events/search",
    );
    return data;
  },
  async create(payload: CreateEventPayload): Promise<EventItem> {
    const { data } = await api.post<EventItem>("/api/events", payload);
    return data;
  },
  async update(id: string, payload: UpdateEventPayload): Promise<EventItem> {
    const { data } = await api.put<EventItem>(`/api/events/${id}`, payload);
    return data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/api/events/${id}`);
  },
  async addSeats(id: string, seats: number): Promise<EventItem> {
    const { data } = await api.post<EventItem>(`/api/events/${id}/add-seats`, { seats });
    return data;
  },
  async book(id: string, tickets: number): Promise<BookingItem> {
    const { data } = await api.post<BookingItem>(`/api/events/${id}/book`, { tickets });
    return data;
  },
};

export const bookingsApi = {
  async mine(): Promise<BookingItem[]> {
    const { data } = await api.get<BookingItem[]>("/api/bookings/me");
    return data;
  },
  async cancel(id: string): Promise<BookingItem> {
    const { data } = await api.post<BookingItem>(`/api/bookings/${id}/cancel`, {});
    return data;
  },
};
