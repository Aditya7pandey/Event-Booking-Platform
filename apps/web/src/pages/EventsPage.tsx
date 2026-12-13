import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { CalendarX, RefreshCw, Search, SlidersHorizontal, X } from "lucide-react";
import { AppHeader } from "../components/AppHeader";
import { EventCard } from "../components/EventCard";
import { eventsApi, getApiErrorMessage } from "../services/apiClient";
import { useAuthStore } from "../store/authStore";
import { toast } from "../store/toastStore";
import type { EventItem, EventSearchFilters } from "../types/api";

const QUICK_CATEGORIES = ["concert", "tech", "business", "art", "sport"];

const EMPTY_FILTERS: Required<EventSearchFilters> = {
  name: "",
  venue: "",
  category: "",
  from: "",
  to: "",
  minPrice: "",
  maxPrice: "",
};

function matchesClientFilters(
  event: EventItem,
  filters: Required<EventSearchFilters>,
): boolean {
  if (
    filters.name.trim() &&
    !event.name.toLowerCase().includes(filters.name.trim().toLowerCase())
  ) {
    return false;
  }
  if (
    filters.venue.trim() &&
    !event.venue.toLowerCase().includes(filters.venue.trim().toLowerCase())
  ) {
    return false;
  }
  if (
    filters.category.trim() &&
    !event.category.toLowerCase().includes(filters.category.trim().toLowerCase())
  ) {
    return false;
  }
  const eventTime = new Date(event.date).getTime();
  if (filters.from && eventTime < new Date(filters.from).getTime()) {
    return false;
  }
  if (filters.to && eventTime > new Date(`${filters.to}T23:59:59.999Z`).getTime()) {
    return false;
  }
  if (filters.minPrice !== "" && event.price < Number(filters.minPrice)) {
    return false;
  }
  if (filters.maxPrice !== "" && event.price > Number(filters.maxPrice)) {
    return false;
  }
  return true;
}

export function EventsPage() {
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === "admin";

  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [isSearchActive, setIsSearchActive] = useState(false);
  const [filters, setFilters] = useState<Required<EventSearchFilters>>(EMPTY_FILTERS);
  const [now] = useState(() => Date.now());

  const hasActiveFilterValues = useMemo(
    () => Object.values(filters).some((value) => value.trim() !== ""),
    [filters],
  );

  const loadUpcomingEvents = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = token
        ? await eventsApi.listUpcoming()
        : await eventsApi.listPublic();
      setEvents(data);
    } catch (requestError) {
      const message = getApiErrorMessage(requestError, "Unable to load events");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let active = true;

    async function initialLoad() {
      setLoading(true);
      setError("");
      try {
        const data = token
          ? await eventsApi.listUpcoming()
          : await eventsApi.listPublic();
        if (active) {
          setEvents(data);
        }
      } catch (requestError) {
        if (active) {
          const message = getApiErrorMessage(requestError, "Unable to load events");
          setError(message);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    initialLoad();
    return () => {
      active = false;
    };
  }, [token]);

  async function runSearch(nextFilters: Required<EventSearchFilters>) {
    if (nextFilters.from && nextFilters.to && nextFilters.from > nextFilters.to) {
      const msg = "Start date cannot be after end date.";
      setError(msg);
      toast.error(msg);
      return;
    }

    if (
      nextFilters.minPrice !== "" &&
      nextFilters.maxPrice !== "" &&
      Number(nextFilters.minPrice) > Number(nextFilters.maxPrice)
    ) {
      const msg = "Minimum price cannot exceed maximum price.";
      setError(msg);
      toast.error(msg);
      return;
    }

    setLoading(true);
    setError("");
    setIsSearchActive(true);

    try {
      if (token) {
        const data = await eventsApi.search(nextFilters);
        setEvents(data);
      } else {
        const publicEvents = await eventsApi.listPublic();
        setEvents(publicEvents.filter((item) => matchesClientFilters(item, nextFilters)));
      }
    } catch (requestError) {
      const message = getApiErrorMessage(requestError, "Unable to search events");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    runSearch(filters);
  }

  async function handleClearFilters() {
    setFilters(EMPTY_FILTERS);
    setIsSearchActive(false);
    await loadUpcomingEvents();
  }

  function toggleQuickCategory(cat: string) {
    const nextCategory = filters.category.toLowerCase() === cat ? "" : cat;
    const updated = { ...filters, category: nextCategory };
    setFilters(updated);

    const stillFiltered = Object.values(updated).some((value) => value.trim() !== "");
    if (stillFiltered) {
      runSearch(updated);
    } else {
      setIsSearchActive(false);
      loadUpcomingEvents();
    }
  }

  return (
    <div className="page-shell">
      <AppHeader />

      <main className="container discovery-main">
        {/* Compact Hero Section */}
        <section className="hero-section">
          <div className="hero-content">
            <h1>Discover Events Worth Experiencing</h1>
            <p className="hero-subtitle">
              Browse upcoming conferences, live music, workshops, and community gatherings.
              Find your next seat in seconds.
            </p>
          </div>

          <form className="search-panel" onSubmit={handleSearchSubmit}>
            <div className="hero-search-row">
              <div className="search-field-primary">
                <Search size={17} className="input-leading-icon" aria-hidden="true" />
                <label htmlFor="name" className="sr-only">
                  Name
                </label>
                <input
                  id="name"
                  type="search"
                  placeholder="Search events by name..."
                  value={filters.name}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, name: e.target.value }))
                  }
                />
              </div>

              <div className="hero-search-actions">
                <button
                  type="button"
                  className={`btn-secondary ${filtersOpen ? "btn-filter-active" : ""}`}
                  aria-expanded={filtersOpen}
                  onClick={() => setFiltersOpen((prev) => !prev)}
                >
                  <SlidersHorizontal size={15} aria-hidden="true" />
                  <span>Filters</span>
                </button>
                <button type="submit" className="btn-primary">
                  Search
                </button>
              </div>
            </div>

            {/* Category Quick Chips */}
            <div className="category-chip-row" aria-label="Quick category filters">
              <button
                type="button"
                className={`chip-btn ${filters.category === "" ? "chip-active" : ""}`}
                onClick={() => {
                  if (filters.category !== "") {
                    toggleQuickCategory(filters.category.toLowerCase());
                  }
                }}
              >
                All Categories
              </button>
              {QUICK_CATEGORIES.map((cat) => {
                const active = filters.category.toLowerCase() === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`chip-btn ${active ? "chip-active" : ""}`}
                    onClick={() => toggleQuickCategory(cat)}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Expandable Detailed Filters */}
            {filtersOpen && (
              <div className="filter-grid">
                <div className="field">
                  <label htmlFor="venue">Venue</label>
                  <input
                    id="venue"
                    type="text"
                    placeholder="City or venue..."
                    value={filters.venue}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, venue: e.target.value }))
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="category">Category</label>
                  <input
                    id="category"
                    type="text"
                    placeholder="e.g. concert, tech"
                    value={filters.category}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, category: e.target.value }))
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="from">From</label>
                  <input
                    id="from"
                    type="date"
                    value={filters.from}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, from: e.target.value }))
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="to">To</label>
                  <input
                    id="to"
                    type="date"
                    value={filters.to}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, to: e.target.value }))
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="minPrice">Min price</label>
                  <input
                    id="minPrice"
                    type="number"
                    min="0"
                    placeholder="0"
                    value={filters.minPrice}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, minPrice: e.target.value }))
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="maxPrice">Max price</label>
                  <input
                    id="maxPrice"
                    type="number"
                    min="0"
                    placeholder="500"
                    value={filters.maxPrice}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, maxPrice: e.target.value }))
                    }
                  />
                </div>
              </div>
            )}

            {(isSearchActive || hasActiveFilterValues) && (
              <div className="filter-footer-bar">
                <span className="filter-hint">
                  {isSearchActive
                    ? "Showing filtered search results"
                    : "Adjust filters and press Search"}
                </span>
                <button
                  type="button"
                  className="btn-link-subtle"
                  onClick={handleClearFilters}
                >
                  <X size={14} aria-hidden="true" />
                  <span>Clear filters</span>
                </button>
              </div>
            )}
          </form>
        </section>

        {/* Results Section */}
        <section aria-labelledby="events-section-heading" className="events-section">
          <div className="section-header-row">
            <h2 id="events-section-heading">
              {isSearchActive ? "Search Results" : "Upcoming Events"}
            </h2>
            {!loading && !error && (
              <span className="count-pill tabular">
                {events.length} {events.length === 1 ? "event" : "events"}
              </span>
            )}
          </div>

          {loading && (
            <div className="loading-region" aria-busy="true">
              <p className="sr-only">Loading events...</p>
              <div className="events-grid">
                {[1, 2, 3].map((item) => (
                  <div key={item} className="skeleton-card" aria-hidden="true">
                    <div className="skeleton-cover" />
                    <div className="skeleton-line skeleton-title" />
                    <div className="skeleton-line skeleton-meta" />
                    <div className="skeleton-line skeleton-meta-short" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && error && (
            <div className="error-state-card" role="alert">
              <p>{error}</p>
              <button
                type="button"
                className="btn-secondary-sm"
                onClick={
                  isSearchActive ? () => runSearch(filters) : loadUpcomingEvents
                }
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Try again</span>
              </button>
            </div>
          )}

          {!loading && !error && events.length === 0 && (
            <div className="empty-state-card">
              <div className="empty-icon-circle" aria-hidden="true">
                <CalendarX size={24} />
              </div>
              <h3>
                {isSearchActive ? "No events match your search" : "No upcoming events"}
              </h3>
              <p>
                {isSearchActive
                  ? "Try clearing some filters or adjusting your date and price range."
                  : "Check back soon for newly scheduled events."}
              </p>
              {isSearchActive && (
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={handleClearFilters}
                >
                  Clear filters
                </button>
              )}
            </div>
          )}

          {!loading && !error && events.length > 0 && (
            <div className="events-grid">
              {events.map((eventItem) => (
                <EventCard
                  key={eventItem.id}
                  event={eventItem}
                  isAdmin={isAdmin}
                  now={now}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
