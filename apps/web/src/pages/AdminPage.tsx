import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Calendar,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { AppHeader } from "../components/AppHeader";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Modal } from "../components/Modal";
import { eventsApi, getApiErrorMessage } from "../services/apiClient";
import { toast } from "../store/toastStore";
import type { EventItem } from "../types/api";
import {
  combineDateAndTimeToIso,
  formatEventDate,
  formatEventTime,
  toLocalDateInput,
  toLocalTimeInput,
} from "../utils/date";

interface EventFormState {
  code: string;
  name: string;
  venue: string;
  category: string;
  date: string;
  time: string;
  price: string;
  seats: string;
}

const EMPTY_FORM: EventFormState = {
  code: "",
  name: "",
  venue: "",
  category: "",
  date: "",
  time: "18:00",
  price: "",
  seats: "",
};

type AdminStatusFilter = "all" | "upcoming" | "sold_out" | "past";

function getAdminStatus(ev: EventItem, now: number) {
  const isPast = new Date(ev.date).getTime() <= now;
  const isSoldOut = ev.seatsAvailable <= 0;
  if (isSoldOut) {
    return { key: "sold_out" as const, label: "Sold out", className: "status-danger" };
  }
  if (isPast) {
    return { key: "past" as const, label: "Past", className: "status-muted" };
  }
  return { key: "upcoming" as const, label: "Available", className: "status-success" };
}

function validateEventForm(
  form: EventFormState,
  mode: "create" | "edit",
  originalSeats = 0,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.code.trim()) errors.code = "Code is required";
  if (!form.name.trim()) errors.name = "Name is required";
  if (!form.venue.trim()) errors.venue = "Venue is required";
  if (!form.category.trim()) errors.category = "Category is required";
  if (!form.date) errors.date = "Date is required";

  if (form.price.trim() === "") {
    errors.price = "Price is required";
  } else {
    const priceNum = Number(form.price);
    if (!Number.isInteger(priceNum) || priceNum < 0) {
      errors.price = "Price must be a whole number 0 or greater";
    }
  }

  if (mode === "create") {
    if (form.seats.trim() === "") {
      errors.seats = "Seats is required";
    } else {
      const seatsNum = Number(form.seats);
      if (!Number.isInteger(seatsNum) || seatsNum <= 0) {
        errors.seats = "Seats must be a positive whole number";
      }
    }
  } else if (form.seats.trim() !== "") {
    const seatsNum = Number(form.seats);
    const unchangedZero = originalSeats === 0 && seatsNum === 0;
    if (!unchangedZero && (!Number.isInteger(seatsNum) || seatsNum <= 0)) {
      errors.seats = "Seats must be a positive whole number";
    }
  }

  return errors;
}

export function AdminPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [statusFilter, setStatusFilter] = useState<AdminStatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [now] = useState(() => Date.now());

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<EventFormState>(EMPTY_FORM);
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [createServerError, setCreateServerError] = useState("");
  const [creating, setCreating] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<EventItem | null>(null);
  const [editForm, setEditForm] = useState<EventFormState>(EMPTY_FORM);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [editServerError, setEditServerError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Action error banner (e.g. delete conflict or add-seats error)
  const [actionError, setActionError] = useState("");

  // Add seats state
  const [seatAmounts, setSeatAmounts] = useState<Record<string, string>>({});
  const [addSeatsTarget, setAddSeatsTarget] = useState<{
    event: EventItem;
    seats: number;
    isCustom: boolean;
  } | null>(null);
  const [addingSeatsId, setAddingSeatsId] = useState<string | null>(null);

  const loadAllEvents = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await eventsApi.listAllAdmin();
      setEvents(data);
    } catch (requestError) {
      const message = getApiErrorMessage(requestError, "Unable to load events");
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      setLoading(true);
      setLoadError("");
      try {
        const data = await eventsApi.listAllAdmin();
        if (active) setEvents(data);
      } catch (requestError) {
        if (active) {
          setLoadError(getApiErrorMessage(requestError, "Unable to load events"));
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

  function openCreateModal() {
    setCreateForm(EMPTY_FORM);
    setCreateErrors({});
    setCreateServerError("");
    setCreateOpen(true);
  }

  async function handleCreateSubmit(event: FormEvent) {
    event.preventDefault();
    const errors = validateEventForm(createForm, "create");
    setCreateErrors(errors);
    setCreateServerError("");
    if (Object.keys(errors).length > 0 || creating) return;

    setCreating(true);
    try {
      const created = await eventsApi.create({
        code: createForm.code.trim(),
        name: createForm.name.trim(),
        venue: createForm.venue.trim(),
        category: createForm.category.trim(),
        date: combineDateAndTimeToIso(createForm.date, createForm.time),
        price: Number(createForm.price),
        seats: Number(createForm.seats),
      });
      setEvents((items) => [created, ...items]);
      setCreateOpen(false);
      setCreateForm(EMPTY_FORM);
      toast.success(`Created event "${created.name}".`);
    } catch (requestError) {
      const message = getApiErrorMessage(requestError, "Unable to create event");
      setCreateServerError(message);
      toast.error(message);
    } finally {
      setCreating(false);
    }
  }

  function openEditModal(item: EventItem) {
    setEditing(item);
    setEditForm({
      code: item.code,
      name: item.name,
      venue: item.venue,
      category: item.category,
      date: toLocalDateInput(item.date),
      time: toLocalTimeInput(item.date),
      price: String(item.price),
      seats: String(item.seatsAvailable),
    });
    setEditErrors({});
    setEditServerError("");
  }

  async function handleEditSubmit(event: FormEvent) {
    event.preventDefault();
    if (!editing || savingEdit) return;

    const errors = validateEventForm(editForm, "edit", editing.seatsAvailable);
    setEditErrors(errors);
    setEditServerError("");
    if (Object.keys(errors).length > 0) return;

    setSavingEdit(true);
    try {
      const seatsNum = Number(editForm.seats);
      const includeSeats =
        editForm.seats.trim() !== "" && Number.isInteger(seatsNum) && seatsNum > 0;

      const updated = await eventsApi.update(editing.id, {
        code: editForm.code.trim(),
        name: editForm.name.trim(),
        venue: editForm.venue.trim(),
        category: editForm.category.trim(),
        date: combineDateAndTimeToIso(editForm.date, editForm.time),
        price: Number(editForm.price),
        ...(includeSeats ? { seats: seatsNum } : {}),
      });

      setEvents((items) =>
        items.map((item) => (item.id === editing.id ? updated : item)),
      );
      setEditing(null);
      toast.success(`Updated event "${updated.name}".`);
    } catch (requestError) {
      const message = getApiErrorMessage(requestError, "Unable to update event");
      setEditServerError(message);
      toast.error(message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function confirmDeleteEvent() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setActionError("");

    try {
      await eventsApi.remove(deleteTarget.id);
      setEvents((items) => items.filter((item) => item.id !== deleteTarget.id));
      toast.success(`Deleted event "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (requestError) {
      const message = getApiErrorMessage(requestError, "Unable to delete event");
      setActionError(message);
      toast.error(message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  function requestAddSeats(eventItem: EventItem, explicitAmount?: number) {
    if (addingSeatsId) return;
    setActionError("");
    const raw =
      explicitAmount !== undefined
        ? explicitAmount
        : Number(seatAmounts[eventItem.id] || 0);
    if (!Number.isInteger(raw) || raw <= 0) {
      const msg = "Enter a positive whole number of seats to add.";
      setActionError(msg);
      toast.error(msg);
      return;
    }

    setAddSeatsTarget({
      event: eventItem,
      seats: raw,
      isCustom: explicitAmount === undefined,
    });
  }

  async function confirmAddSeats() {
    if (!addSeatsTarget || addingSeatsId) return;
    const { event: eventItem, seats, isCustom } = addSeatsTarget;

    setAddingSeatsId(eventItem.id);
    setActionError("");
    try {
      const updated = await eventsApi.addSeats(eventItem.id, seats);
      setEvents((items) =>
        items.map((item) => (item.id === eventItem.id ? updated : item)),
      );
      if (isCustom) {
        setSeatAmounts((current) => ({ ...current, [eventItem.id]: "" }));
      }
      toast.success(`Added ${seats} seats to "${eventItem.name}".`);
      setAddSeatsTarget(null);
    } catch (requestError) {
      const message = getApiErrorMessage(requestError, "Unable to add seats");
      setActionError(message);
      toast.error(message);
      setAddSeatsTarget(null);
    } finally {
      setAddingSeatsId(null);
    }
  }

  const filteredEvents = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      const status = getAdminStatus(ev, now);
      if (statusFilter !== "all" && status.key !== statusFilter) return false;
      if (!needle) return true;
      return (
        ev.code.toLowerCase().includes(needle) ||
        ev.name.toLowerCase().includes(needle) ||
        ev.venue.toLowerCase().includes(needle) ||
        ev.category.toLowerCase().includes(needle)
      );
    });
  }, [events, statusFilter, searchQuery, now]);

  return (
    <div className="page-shell">
      <AppHeader />

      <main className="container admin-main">
        <div className="page-header-row">
          <div>
            <h1>Admin Dashboard</h1>
            <p className="page-subtitle">
              Create, update, delete, and manage seat availability for all events.
            </p>
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={openCreateModal}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Create Event</span>
          </button>
        </div>

        {actionError && (
          <div className="alert-banner" role="alert">
            {actionError}
          </div>
        )}

        <section className="panel-card" aria-label="Events management">
          <div className="panel-toolbar">
            <div className="tab-group" role="tablist" aria-label="Filter events by status">
              {(
                [
                  ["all", `All (${events.length})`],
                  ["upcoming", "Available"],
                  ["sold_out", "Sold Out"],
                  ["past", "Past"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === key}
                  className={statusFilter === key ? "tab-active" : undefined}
                  onClick={() => setStatusFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="toolbar-search-wrap">
              <Search size={15} className="input-leading-icon" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search admin events"
                placeholder="Search code, event, venue..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {loading && (
            <div className="state-card-inline" aria-busy="true">
              <Loader2 size={18} className="spin" aria-hidden="true" />
              <span>Loading events...</span>
            </div>
          )}

          {!loading && loadError && (
            <div className="error-state-inline" role="alert">
              <p>{loadError}</p>
              <button
                type="button"
                className="btn-secondary-sm"
                onClick={loadAllEvents}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Try again</span>
              </button>
            </div>
          )}

          {!loading && !loadError && events.length === 0 && (
            <div className="empty-inline">
              <p>No events created yet. Create your first event to get started.</p>
            </div>
          )}

          {!loading && !loadError && events.length > 0 && filteredEvents.length === 0 && (
            <div className="empty-inline">
              <p>No events match the active filter.</p>
              <button
                type="button"
                className="btn-link-subtle"
                onClick={() => {
                  setStatusFilter("all");
                  setSearchQuery("");
                }}
              >
                Reset filters
              </button>
            </div>
          )}

          {!loading && !loadError && filteredEvents.length > 0 && (
            <div className="admin-events-list">
              {filteredEvents.map((ev) => {
                const status = getAdminStatus(ev, now);
                const isAdding = addingSeatsId === ev.id;

                return (
                  <article
                    key={ev.id}
                    className="admin-event-row"
                    aria-label={ev.name}
                  >
                    <div className="admin-event-info">
                      <div className="admin-event-badges">
                        <span className="code-pill">{ev.code}</span>
                        <span className="event-cat-pill">{ev.category}</span>
                        <span className={`status-pill ${status.className}`}>
                          {status.label}
                        </span>
                      </div>

                      <h2>{ev.name}</h2>

                      <div className="admin-event-meta">
                        <span className="meta-item">
                          <MapPin size={14} aria-hidden="true" />
                          <span>{ev.venue}</span>
                        </span>
                        <span className="meta-item tabular">
                          <Calendar size={14} aria-hidden="true" />
                          <span>
                            {formatEventDate(ev.date)}
                            {formatEventTime(ev.date)
                              ? ` · ${formatEventTime(ev.date)}`
                              : ""}
                          </span>
                        </span>
                        <span className="meta-item tabular admin-price-text">
                          ${ev.price} / ticket
                        </span>
                      </div>
                    </div>

                    <div className="admin-event-seats">
                      <div className="seats-readout tabular">
                        <Users size={15} aria-hidden="true" />
                        <strong>{ev.seatsAvailable} seats available</strong>
                      </div>

                      <div className="add-seats-controls">
                        <button
                          type="button"
                          className="btn-secondary-sm"
                          disabled={isAdding}
                          onClick={() => requestAddSeats(ev, 50)}
                          title="Quickly add 50 seats"
                        >
                          +50 Seats
                        </button>

                        <div className="add-seats-custom">
                          <label htmlFor={`seats-${ev.id}`} className="sr-only">
                            Additional seats for {ev.name}
                          </label>
                          <input
                            id={`seats-${ev.id}`}
                            type="number"
                            min="1"
                            step="1"
                            placeholder="Qty"
                            aria-label={`Additional seats for ${ev.name}`}
                            value={seatAmounts[ev.id] || ""}
                            onChange={(e) =>
                              setSeatAmounts((prev) => ({
                                ...prev,
                                [ev.id]: e.target.value,
                              }))
                            }
                          />
                          <button
                            type="button"
                            className="btn-primary-sm"
                            disabled={isAdding}
                            onClick={() => requestAddSeats(ev)}
                          >
                            Add Seats
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="admin-event-actions">
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        onClick={() => openEditModal(ev)}
                      >
                        <Pencil size={14} aria-hidden="true" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        className="btn-danger-outline-sm"
                        onClick={() => setDeleteTarget(ev)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Create Event Modal */}
      <Modal
        open={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Create Event"
        subtitle="Fill in the event details to publish it to the catalog."
      >
        <form
          aria-label="Create event"
          className="modal-form"
          onSubmit={handleCreateSubmit}
          noValidate
        >
          {createServerError && (
            <div className="alert-banner" role="alert">
              {createServerError}
            </div>
          )}

          <div className="modal-form-grid">
            <div className="field">
              <label htmlFor="create-code">Code</label>
              <input
                id="create-code"
                type="text"
                placeholder="EVT-109"
                value={createForm.code}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, code: e.target.value }))
                }
                aria-invalid={Boolean(createErrors.code)}
              />
              {createErrors.code && (
                <span className="field-error">{createErrors.code}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="create-category">Category</label>
              <input
                id="create-category"
                type="text"
                placeholder="concert, tech, business..."
                value={createForm.category}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, category: e.target.value }))
                }
                aria-invalid={Boolean(createErrors.category)}
              />
              {createErrors.category && (
                <span className="field-error">{createErrors.category}</span>
              )}
            </div>

            <div className="field field-span-2">
              <label htmlFor="create-name">Name</label>
              <input
                id="create-name"
                type="text"
                placeholder="Event title"
                value={createForm.name}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, name: e.target.value }))
                }
                aria-invalid={Boolean(createErrors.name)}
              />
              {createErrors.name && (
                <span className="field-error">{createErrors.name}</span>
              )}
            </div>

            <div className="field field-span-2">
              <label htmlFor="create-venue">Venue</label>
              <input
                id="create-venue"
                type="text"
                placeholder="Venue name and city"
                value={createForm.venue}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, venue: e.target.value }))
                }
                aria-invalid={Boolean(createErrors.venue)}
              />
              {createErrors.venue && (
                <span className="field-error">{createErrors.venue}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="create-date">Date</label>
              <input
                id="create-date"
                type="date"
                value={createForm.date}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, date: e.target.value }))
                }
                aria-invalid={Boolean(createErrors.date)}
              />
              {createErrors.date && (
                <span className="field-error">{createErrors.date}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="create-time">Time</label>
              <input
                id="create-time"
                type="time"
                value={createForm.time}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, time: e.target.value }))
                }
              />
            </div>

            <div className="field">
              <label htmlFor="create-price">Price ($)</label>
              <input
                id="create-price"
                type="number"
                min="0"
                step="1"
                placeholder="75"
                value={createForm.price}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, price: e.target.value }))
                }
                aria-invalid={Boolean(createErrors.price)}
              />
              {createErrors.price && (
                <span className="field-error">{createErrors.price}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="create-seats">Seats</label>
              <input
                id="create-seats"
                type="number"
                min="1"
                step="1"
                placeholder="100"
                value={createForm.seats}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, seats: e.target.value }))
                }
                aria-invalid={Boolean(createErrors.seats)}
              />
              {createErrors.seats && (
                <span className="field-error">{createErrors.seats}</span>
              )}
            </div>
          </div>

          <div className="modal-form-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={creating}
            >
              {creating && <Loader2 size={15} className="spin" aria-hidden="true" />}
              <span>{creating ? "Creating..." : "Create Event"}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Event Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => !savingEdit && setEditing(null)}
        title="Edit Event"
        subtitle={editing ? `Updating ${editing.code} · ${editing.name}` : undefined}
      >
        <form
          aria-label="Edit event"
          className="modal-form"
          onSubmit={handleEditSubmit}
          noValidate
        >
          {editServerError && (
            <div className="alert-banner" role="alert">
              {editServerError}
            </div>
          )}

          <div className="modal-form-grid">
            <div className="field">
              <label htmlFor="edit-code">Code</label>
              <input
                id="edit-code"
                type="text"
                value={editForm.code}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, code: e.target.value }))
                }
                aria-invalid={Boolean(editErrors.code)}
              />
              {editErrors.code && (
                <span className="field-error">{editErrors.code}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="edit-category">Category</label>
              <input
                id="edit-category"
                type="text"
                value={editForm.category}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, category: e.target.value }))
                }
                aria-invalid={Boolean(editErrors.category)}
              />
              {editErrors.category && (
                <span className="field-error">{editErrors.category}</span>
              )}
            </div>

            <div className="field field-span-2">
              <label htmlFor="edit-name">Name</label>
              <input
                id="edit-name"
                type="text"
                value={editForm.name}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, name: e.target.value }))
                }
                aria-invalid={Boolean(editErrors.name)}
              />
              {editErrors.name && (
                <span className="field-error">{editErrors.name}</span>
              )}
            </div>

            <div className="field field-span-2">
              <label htmlFor="edit-venue">Venue</label>
              <input
                id="edit-venue"
                type="text"
                value={editForm.venue}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, venue: e.target.value }))
                }
                aria-invalid={Boolean(editErrors.venue)}
              />
              {editErrors.venue && (
                <span className="field-error">{editErrors.venue}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="edit-date">Date</label>
              <input
                id="edit-date"
                type="date"
                value={editForm.date}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, date: e.target.value }))
                }
                aria-invalid={Boolean(editErrors.date)}
              />
              {editErrors.date && (
                <span className="field-error">{editErrors.date}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="edit-time">Time</label>
              <input
                id="edit-time"
                type="time"
                value={editForm.time}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, time: e.target.value }))
                }
              />
            </div>

            <div className="field">
              <label htmlFor="edit-price">Price ($)</label>
              <input
                id="edit-price"
                type="number"
                min="0"
                step="1"
                value={editForm.price}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, price: e.target.value }))
                }
                aria-invalid={Boolean(editErrors.price)}
              />
              {editErrors.price && (
                <span className="field-error">{editErrors.price}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="edit-seats">Seats</label>
              <input
                id="edit-seats"
                type="number"
                min="1"
                step="1"
                value={editForm.seats}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, seats: e.target.value }))
                }
                aria-invalid={Boolean(editErrors.seats)}
              />
              {editErrors.seats && (
                <span className="field-error">{editErrors.seats}</span>
              )}
            </div>
          </div>

          <div className="modal-form-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setEditing(null)}
              disabled={savingEdit}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={savingEdit}
            >
              {savingEdit && <Loader2 size={15} className="spin" aria-hidden="true" />}
              <span>{savingEdit ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Seats Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(addSeatsTarget)}
        title="Add seats?"
        description={
          addSeatsTarget
            ? `Is it okay to add ${addSeatsTarget.seats} seat${
                addSeatsTarget.seats === 1 ? "" : "s"
              } to "${addSeatsTarget.event.name}" (${addSeatsTarget.event.code})? Available seats will increase from ${addSeatsTarget.event.seatsAvailable} to ${
                addSeatsTarget.event.seatsAvailable + addSeatsTarget.seats
              }.`
            : ""
        }
        confirmLabel="Confirm Add Seats"
        cancelLabel="Cancel"
        tone="primary"
        loading={Boolean(addingSeatsId)}
        onConfirm={confirmAddSeats}
        onCancel={() => !addingSeatsId && setAddSeatsTarget(null)}
      />

      {/* Delete Event Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete event?"
        description={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.name}" (${deleteTarget.code})? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete Event"
        cancelLabel="Cancel"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDeleteEvent}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
