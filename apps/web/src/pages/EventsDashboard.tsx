import { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuthStore, type AuthUser } from "../store/authStore";

interface EventItem {
  id: string;
  name: string;
  venue: string;
  category: string;
  date: string;
  price: number;
  seatsAvailable: number;
}

function storedUser(): AuthUser | null {
  const value = localStorage.getItem("user");
  if (!value) return null;

  try {
    return JSON.parse(value) as AuthUser;
  } catch {
    return null;
  }
}

export function EventsDashboard() {
  const navigate = useNavigate();
  const clearSession = useAuthStore((state) => state.clearSession);
  const storedToken = localStorage.getItem("token");
  const user = useAuthStore((state) => state.user) || storedUser();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!storedToken) {
      navigate("/login", { replace: true });
      return;
    }

    async function loadEvents() {
      try {
        const response = await api.get<EventItem[]>("/api/events", {
          headers: { Authorization: `Bearer ${storedToken}` },
        });
        setEvents(response.data);
      } catch (requestError) {
        if (axios.isAxiosError<{ message?: string }>(requestError)) {
          setError(requestError.response?.data.message || "Unable to load events");
        } else {
          setError("Unable to load events");
        }
      } finally {
        setLoading(false);
      }
    }

    loadEvents();
  }, [navigate, storedToken]);

  function signOut() {
    clearSession();
    navigate("/login", { replace: true });
  }

  if (!storedToken) return null;

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <Link className="dashboard-brand" to="/">Evently</Link>
        <nav aria-label="Main navigation">
          <Link to="/bookings">My Bookings</Link>
          {user?.role === "admin" && <Link to="/admin">Admin</Link>}
          <button type="button" onClick={signOut}>Sign out</button>
        </nav>
      </header>

      <main className="events-main">
        <h1>Upcoming events</h1>

        {loading && <p className="loading-state">Loading events...</p>}
        {!loading && error && <div className="alert" role="alert">{error}</div>}
        {!loading && !error && events.length === 0 && (
          <p className="empty-state">No upcoming events</p>
        )}

        {!loading && !error && events.length > 0 && (
          <div className="event-grid">
            {events.map((event) => {
              const started = new Date(event.date).getTime() <= Date.now();
              const soldOut = event.seatsAvailable <= 0;
              const disabled = started || soldOut;

              return (
                <article className="event-card" key={event.id} aria-label={event.name}>
                  <div className="event-card-top">
                    <span className="event-category">{event.category}</span>
                    {soldOut && <span className="event-status">Sold out</span>}
                    {!soldOut && started && <span className="event-status">Started</span>}
                  </div>
                  {!soldOut && <h2>{event.name}</h2>}
                  <p className="event-venue">{event.venue}</p>
                  <p className="event-date">
                    {new Date(event.date).toLocaleString([], {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                  <div className="event-card-footer">
                    <strong>${event.price}</strong>
                    <button type="button" disabled={disabled}>Book</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
