import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Tag,
  Ticket,
  Users,
} from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import { EventArt } from "../components/EventArt";
import { eventsApi, getApiErrorMessage } from "../services/apiClient";
import { useAuthStore } from "../store/authStore";
import { toast } from "../store/toastStore";
import type { BookingItem, EventItem } from "../types/api";
import { formatEventDate, formatEventTime } from "../utils/date";

export function EventDetailsPage() {
  const { id } = useParams();
  const location = useLocation();
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === "admin";

  const initialEventFromState =
    (location.state as { event?: EventItem } | null)?.event ?? null;

  const [event, setEvent] = useState<EventItem | null>(initialEventFromState);
  const [ticketInput, setTicketInput] = useState("1");
  const [loading, setLoading] = useState(!initialEventFromState && Boolean(id));
  const [error, setError] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lastBooking, setLastBooking] = useState<BookingItem | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (!id) return;
    let active = true;

    async function loadEvent() {
      if (!initialEventFromState) {
        setLoading(true);
      }
      setError("");

      try {
        let found: EventItem | undefined;
        if (token) {
          found = await eventsApi.getById(id!);
        } else {
          const publicEvents = await eventsApi.listPublic();
          found = publicEvents.find((item) => item.id === id);
        }

        if (!active) return;

        if (!found) {
          setEvent(null);
        } else {
          setEvent(found);
          setError("");
        }
      } catch (requestError) {
        if (!active) return;
        const message = getApiErrorMessage(requestError, "Unable to load event");
        if (message.toLowerCase().includes("not found")) {
          setEvent(null);
        } else {
          setError(message);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadEvent();
    return () => {
      active = false;
    };
  }, [id, token, initialEventFromState]);

  const parsedTickets = Number(ticketInput);
  const isWholePositive =
    ticketInput.trim() !== "" &&
    Number.isInteger(parsedTickets) &&
    parsedTickets >= 1;

  const seatsAvailable = event?.seatsAvailable ?? 0;
  const eventStarted = event ? new Date(event.date).getTime() <= now : false;
  const soldOut = seatsAvailable <= 0;
  const unavailable = eventStarted || soldOut;

  let quantityValidationError = "";
  if (event && !unavailable) {
    if (!isWholePositive) {
      quantityValidationError = "Enter at least 1 whole ticket.";
    } else if (parsedTickets > seatsAvailable) {
      quantityValidationError = `Only ${seatsAvailable} seat${seatsAvailable === 1 ? "" : "s"} available.`;
    }
  }

  const validTickets = isWholePositive ? parsedTickets : 1;
  const canSubmit =
    Boolean(event) &&
    !unavailable &&
    !submitting &&
    isWholePositive &&
    parsedTickets <= seatsAvailable;

  function stepTickets(delta: number) {
    const base = isWholePositive ? parsedTickets : 1;
    const next = Math.min(Math.max(1, seatsAvailable), Math.max(1, base + delta));
    setTicketInput(String(next));
    setBookingError("");
  }

  async function handleBookTickets() {
    if (!event || !id || !canSubmit) return;

    setBookingError("");
    setSubmitting(true);

    try {
      const booking = await eventsApi.book(id, parsedTickets);
      const updatedSeats = Math.max(0, event.seatsAvailable - parsedTickets);

      setEvent((current) =>
        current ? { ...current, seatsAvailable: updatedSeats } : current,
      );
      setLastBooking(booking);
      setTicketInput(updatedSeats > 0 ? "1" : "0");
      toast.success(
        `Booked ${parsedTickets} ticket${parsedTickets === 1 ? "" : "s"} for ${event.name}!`,
      );
    } catch (requestError) {
      const message = getApiErrorMessage(requestError, "Unable to book tickets");
      setBookingError(message);
      toast.error(message);

      if (token) {
        eventsApi
          .getById(id)
          .then((fresh) => setEvent(fresh))
          .catch(() => {});
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page-shell">
      <AppHeader />

      <main className="container details-main">
        <div className="details-back-row">
          <Link className="btn-link-subtle" to="/">
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Back to Explore Events</span>
          </Link>
        </div>

        {loading && (
          <div className="state-card" aria-busy="true">
            <Loader2 size={20} className="spin" aria-hidden="true" />
            <p>Loading event details...</p>
          </div>
        )}

        {!loading && !event && (
          <div className="empty-state-card">
            {error && (
              <div className="alert-banner" role="alert">
                {error}
              </div>
            )}
            <h1>Event not found</h1>
            <p>This event may have been removed or is no longer available.</p>
            <Link className="btn-primary-sm" to="/">
              Back to Events
            </Link>
          </div>
        )}

        {!loading && event && (
          <div className="details-layout">
            {/* Left Column: Event Information */}
            <section className="details-info-card">
              <div className="details-cover">
                <EventArt
                  category={event.category}
                  imageUrl={event.imageUrl}
                  alt={event.name}
                />
              </div>

              <div className="details-body">
                <div className="details-badges-row">
                  <span className="event-cat-pill">
                    <Tag size={12} aria-hidden="true" />
                    <span>{event.category}</span>
                  </span>
                  <span className="code-pill">{event.code}</span>
                  {soldOut && (
                    <span className="status-pill status-danger">Sold out</span>
                  )}
                  {!soldOut && eventStarted && (
                    <span className="status-pill status-muted">Started</span>
                  )}
                </div>

                <h1>{event.name}</h1>

                {event.description && (
                  <p className="details-description">{event.description}</p>
                )}

                <div className="details-meta-grid">
                  <div className="details-meta-item">
                    <div className="details-meta-icon" aria-hidden="true">
                      <Calendar size={18} />
                    </div>
                    <div>
                      <span className="details-meta-label">Date</span>
                      <strong className="tabular">{formatEventDate(event.date)}</strong>
                    </div>
                  </div>

                  <div className="details-meta-item">
                    <div className="details-meta-icon" aria-hidden="true">
                      <Clock size={18} />
                    </div>
                    <div>
                      <span className="details-meta-label">Time</span>
                      <strong className="tabular">
                        {formatEventTime(event.date) || "TBA"}
                      </strong>
                    </div>
                  </div>

                  <div className="details-meta-item">
                    <div className="details-meta-icon" aria-hidden="true">
                      <MapPin size={18} />
                    </div>
                    <div>
                      <span className="details-meta-label">Venue</span>
                      <strong>{event.venue}</strong>
                    </div>
                  </div>

                  <div className="details-meta-item">
                    <div className="details-meta-icon" aria-hidden="true">
                      <Users size={18} />
                    </div>
                    <div>
                      <span className="details-meta-label">Available Seats</span>
                      <strong className="tabular">
                        {event.seatsAvailable} seat{event.seatsAvailable === 1 ? "" : "s"} available
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Right Column: Ticket Booking Panel */}
            <aside className="details-booking-card" aria-labelledby="booking-section-title">
              <div className="booking-card-header">
                <div className="booking-header-title">
                  <Ticket size={18} aria-hidden="true" />
                  <h2 id="booking-section-title">Book Tickets</h2>
                </div>
                <div className="booking-unit-price tabular">
                  <strong>${event.price}</strong>
                  <span>/ ticket</span>
                </div>
              </div>

              <div className="booking-card-body">
                {bookingError && (
                  <div className="alert-banner" role="alert">
                    {bookingError}
                  </div>
                )}

                {lastBooking && (
                  <div className="success-banner" role="status">
                    <CheckCircle2 size={18} aria-hidden="true" />
                    <div>
                      <strong>Booking confirmed</strong>
                      <p className="tabular">
                        {lastBooking.tickets} ticket{lastBooking.tickets === 1 ? "" : "s"} · Total $
                        {lastBooking.totalPrice}
                      </p>
                      <Link to="/bookings" className="success-banner-link">
                        View in My Bookings →
                      </Link>
                    </div>
                  </div>
                )}

                {!token ? (
                  <div className="booking-auth-gate">
                    <p>Please log in to select tickets and confirm your booking.</p>
                    <Link
                      className="btn-primary btn-full"
                      to="/login"
                      state={{ from: `/events/${event.id}` }}
                    >
                      Login to Book Tickets
                    </Link>
                    <p className="booking-auth-sub">
                      New to Evently?{" "}
                      <Link to="/register" state={{ from: `/events/${event.id}` }}>
                        Register an account
                      </Link>
                    </p>
                  </div>
                ) : isAdmin ? (
                  <div className="booking-auth-gate">
                    <p>
                      Admin accounts manage events and cannot book personal tickets.
                    </p>
                    <Link className="btn-secondary btn-full" to="/admin">
                      Manage in Admin Dashboard
                    </Link>
                  </div>
                ) : (
                  <>
                    {unavailable && (
                      <div className="info-banner" role="status">
                        {soldOut
                          ? "This event is currently sold out."
                          : "This event has already started and booking is closed."}
                      </div>
                    )}

                    <div className="ticket-selector-row">
                      <div className="ticket-selector-label">
                        <label htmlFor="tickets">Tickets</label>
                        <span className="tabular">
                          {soldOut
                            ? "No seats left"
                            : `${event.seatsAvailable} available`}
                        </span>
                      </div>

                      <div className="ticket-stepper">
                        <button
                          type="button"
                          className="stepper-btn"
                          aria-label="Decrease tickets"
                          disabled={unavailable || validTickets <= 1}
                          onClick={() => stepTickets(-1)}
                        >
                          <Minus size={15} aria-hidden="true" />
                        </button>
                        <input
                          id="tickets"
                          type="number"
                          min="1"
                          max={Math.max(1, event.seatsAvailable)}
                          step="1"
                          disabled={unavailable}
                          value={ticketInput}
                          aria-invalid={Boolean(quantityValidationError)}
                          onChange={(e) => {
                            setTicketInput(e.target.value);
                            setBookingError("");
                          }}
                        />
                        <button
                          type="button"
                          className="stepper-btn"
                          aria-label="Increase tickets"
                          disabled={unavailable || validTickets >= event.seatsAvailable}
                          onClick={() => stepTickets(1)}
                        >
                          <Plus size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {quantityValidationError && (
                      <p className="field-error" aria-live="polite">
                        {quantityValidationError}
                      </p>
                    )}

                    <div className="booking-summary-box">
                      <div className="summary-line">
                        <span>
                          {validTickets} × ${event.price}
                        </span>
                        <span className="tabular">${event.price * validTickets}</span>
                      </div>
                      <div className="summary-total-row">
                        <span>Total</span>
                        <strong className="tabular">
                          Total: ${event.price * validTickets}
                        </strong>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn-primary btn-full"
                      disabled={!canSubmit}
                      onClick={handleBookTickets}
                    >
                      {submitting && (
                        <Loader2 size={16} className="spin" aria-hidden="true" />
                      )}
                      <span>
                        {submitting
                          ? "Booking..."
                          : soldOut
                            ? "Sold out"
                            : eventStarted
                              ? "Event started"
                              : "Book Tickets"}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
