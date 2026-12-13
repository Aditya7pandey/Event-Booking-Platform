export type UserRole = "user" | "admin";

export interface AuthUser {
  id: string;
  name: string | null;
  email: string;
  role: UserRole;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface EventItem {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  date: string;
  price: number;
  seatsAvailable: number;
  description?: string;
  imageUrl?: string;
}

export type BookingStatus = "confirmed" | "cancelled";

export interface BookingItem {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  event: EventItem;
}

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  from?: string;
  to?: string;
  minPrice?: string;
  maxPrice?: string;
}

export interface CreateEventPayload {
  code: string;
  name: string;
  venue: string;
  category: string;
  date: string;
  price: number;
  seats: number;
}

export type UpdateEventPayload = Partial<CreateEventPayload>;
