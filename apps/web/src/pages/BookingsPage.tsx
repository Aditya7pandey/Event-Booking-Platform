import { useCallback, useEffect, useState } from "react";
import { Calendar, Loader2, MapPin, RefreshCw, Ticket } from "lucide-react";
import { Link } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { bookingsApi, getApiErrorMessage } from "../services/apiClient";
import { toast } from "../store/toastStore";
import type { BookingItem } from "../types/api";
import { formatBookingDate, formatEventDate, formatEventTime } from "../utils/date";

export function BookingsPage() {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "confirmed" | "cancelled">("all");
  const [confirmTarget, setConfirmTarget] = useState<BookingItem | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [now] = useState(() => Date.now());

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await bookingsApi.mine();
      setBookings(data);
    } catch (requestError) {
      const message = getApiErrorMessage(
        requestError,
        "Unable to retrieve bookings",
      );
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      setLoading(true);
      setError("");
      try {
        const data = await bookingsApi.mine();
        if (active) setBookings(data);
      } catch (requestError) {
        if (active) {
          setError(
            getApiErrorMessage(requestError, "Unable to retrieve bookings"),
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    init();
    return () => {
      active = false;
    };
  }, []);

  async function confirmCancellation() {
    if (!confirmTarget || cancelling) return;

    setCancelling(true);
    setError("");

    try {
      await bookingsApi.cancel(confirmTarget.id);
      toast.success(`Cancelled booking for ${confirmTarget.event.name}.`);
      setConfirmTarget(null);

      try {
        const refreshed = await bookingsApi.mine();
        setBookings(refreshed);
      } catch {
        setBookings((items) =>
          items.map((item) =>
            item.id === confirmTarget.id
              ? { ...item, status: "cancelled" }
              : item,
          ),
        );
      }
    } catch (requestError) {
      const message = getApiErrorMessage(
        requestError,
        "Unable to cancel booking",
      );
      setError(message);
      toast.error(message);
      setConfirmTarget(null);
    } finally {
      setCancelling(false);
    }
  }

  const visibleBookings = bookings.filter((item) => {
    if (statusFilter !== "all" && item.status !== statusFilter) return false;
    return true;
  });

  return (
    <div className="page-shell">
      <AppHeader />

      <main className="container bookings-main">
        <div className="page-header-row">
          <div>
            <h1>My Bookings</h1>
            <p className="page-subtitle">
              View your ticket bookings and manage upcoming reservations.
            </p>
          </div>
          <Link className="btn-primary-sm" to="/">
            Explore Events
          </Link>
        </div>

        {loading && (
          <div className="state-card" aria-busy="true">
            <Loader2 size={20} className="spin" aria-hidden="true" />
            <p>Loading bookings...</p>
          </div>
        )}

        {!loading && error && (
          <div className="error-state-card" role="alert">
            <p>{error}</p>
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={loadBookings}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Try again</span>
            </button>
          </div>
        )}

        {!loading && !error && bookings.length === 0 && (
          <div className="empty-state-card">
            <div className="empty-icon-circle" aria-hidden="true">
              <Ticket size={24} />
            </div>
            <h2>No bookings yet</h2>
            <p>When you book tickets for an event, your reservations will appear here.</p>
            <Link className="btn-primary-sm" to="/">
              Discover Events
            </Link>
          </div>
        )}

        {!loading && bookings.length > 0 && (
          <section className="panel-card">
            <div className="panel-toolbar">
              <div className="tab-group" role="tablist" aria-label="Filter bookings by status">
                {(["all", "confirmed", "cancelled"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === tab}
                    className={statusFilter === tab ? "tab-active" : undefined}
                    onClick={() => setStatusFilter(tab)}
                  >
                    {tab === "all"
                      ? `All (${bookings.length})`
                      : tab === "confirmed"
                        ? "Confirmed"
                        : "Cancelled"}
                  </button>
                ))}
              </div>
            </div>

            <div className="bookings-list">
              {visibleBookings.map((booking) => {
                const isConfirmed = booking.status === "confirmed";
                const eventStarted = booking.event?.date
                  ? new Date(booking.event.date).getTime() <= now
                  : false;

                return (
                  <article
                    key={booking.id}
                    className="booking-item-card"
                    aria-label={booking.event.name}
                  >
                    <div className="booking-item-main">
                      <div className="booking-item-top">
                        <Link
                          to={`/events/${booking.eventId}`}
                          className="booking-event-link"
                        >
                          <h2>{booking.event.name}</h2>
                        </Link>
                        <span
                          className={`status-pill ${
                            isConfirmed ? "status-success" : "status-muted"
                          }`}
                        >
                          {isConfirmed ? "Confirmed" : "Cancelled"}
                        </span>
                      </div>

                      <div className="booking-meta-row">
                        {booking.event.venue && (
                          <span className="meta-item">
                            <MapPin size={14} aria-hidden="true" />
                            <span>{booking.event.venue}</span>
                          </span>
                        )}
                        {booking.event.date && (
                          <span className="meta-item tabular">
                            <Calendar size={14} aria-hidden="true" />
                            <span>
                              {formatEventDate(booking.event.date)}
                              {formatEventTime(booking.event.date)
                                ? ` · ${formatEventTime(booking.event.date)}`
                                : ""}
                            </span>
                          </span>
                        )}
                      </div>

                      <p className="booking-booked-at tabular">
                        Booked on {formatBookingDate(booking.bookedAt)}
                      </p>
                    </div>

                    <div className="booking-item-right">
                      <div className="booking-totals">
                        <span className="booking-tickets tabular">
                          {booking.tickets} {booking.tickets === 1 ? "ticket" : "tickets"}
                        </span>
                        <strong className="booking-price tabular">
                          ${booking.totalPrice}
                        </strong>
                      </div>

                      {isConfirmed && !eventStarted ? (
                        <button
                          type="button"
                          className="btn-danger-outline-sm"
                          onClick={() => setConfirmTarget(booking)}
                        >
                          Cancel Booking
                        </button>
                      ) : isConfirmed && eventStarted ? (
                        <span className="muted-note">Event started</span>
                      ) : null}
                    </div>
                  </article>
                );
              })}

              {visibleBookings.length === 0 && (
                <div className="empty-inline">
                  <p>No {statusFilter} bookings found.</p>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title="Cancel booking?"
        description={
          confirmTarget
            ? `Are you sure you want to cancel your ${confirmTarget.tickets} ticket${
                confirmTarget.tickets === 1 ? "" : "s"
              } for "${confirmTarget.event.name}"? Your seats will be released.`
            : ""
        }
        confirmLabel="Confirm Cancellation"
        cancelLabel="Keep Booking"
        tone="danger"
        loading={cancelling}
        onConfirm={confirmCancellation}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
