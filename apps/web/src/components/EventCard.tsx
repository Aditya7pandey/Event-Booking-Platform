import { ArrowRight, Calendar, MapPin, Users } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type { EventItem } from "../types/api";
import { formatEventDate, formatEventTime } from "../utils/date";
import { EventArt } from "./EventArt";

interface EventCardProps {
  event: EventItem;
  isAdmin: boolean;
  now: number;
}

export function EventCard({ event, isAdmin, now }: EventCardProps) {
  const navigate = useNavigate();
  const eventTime = new Date(event.date).getTime();
  const started = !Number.isNaN(eventTime) && eventTime <= now;
  const soldOut = event.seatsAvailable <= 0;
  const unavailable = started || soldOut;

  const formattedDate = formatEventDate(event.date);
  const formattedTime = formatEventTime(event.date);

  return (
    <article className="event-card" aria-label={event.name}>
      <Link
        to={`/events/${event.id}`}
        state={{ event }}
        className="event-card-cover-link"
        tabIndex={-1}
        aria-hidden="true"
      >
        <div className="event-card-cover">
          <EventArt category={event.category} imageUrl={event.imageUrl} alt={event.name} />
          <span className="event-cat-badge">{event.category}</span>
          {soldOut && <span className="event-status-badge badge-danger">Sold out</span>}
          {!soldOut && started && (
            <span className="event-status-badge badge-muted">Started</span>
          )}
        </div>
      </Link>

      <div className="event-card-body">
        <Link to={`/events/${event.id}`} state={{ event }} className="event-card-title-link">
          <h2>{event.name}</h2>
        </Link>

        <div className="event-card-meta">
          <div className="meta-row">
            <Calendar size={14} className="meta-icon" aria-hidden="true" />
            <span className="tabular">
              {formattedDate}
              {formattedTime ? ` · ${formattedTime}` : ""}
            </span>
          </div>

          <div className="meta-row">
            <MapPin size={14} className="meta-icon" aria-hidden="true" />
            <span className="truncate">{event.venue}</span>
          </div>

          <div className="meta-row">
            <Users size={14} className="meta-icon" aria-hidden="true" />
            <span className="tabular">
              {soldOut ? "0 seats available" : `${event.seatsAvailable} seats available`}
            </span>
          </div>
        </div>
      </div>

      <div className="event-card-footer">
        <div className="event-price-block">
          <span className="event-price tabular">${event.price}</span>
          <span className="event-price-unit">per ticket</span>
        </div>

        <div className="event-card-actions">
          <Link to={`/events/${event.id}`} state={{ event }} className="btn-link-subtle">
            View Details
          </Link>

          {isAdmin ? (
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={() => navigate("/admin")}
            >
              Manage
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary-sm"
              disabled={unavailable}
              onClick={() => navigate(`/events/${event.id}`, { state: { event } })}
            >
              Book Tickets
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
