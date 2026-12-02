import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  MapPin,
  Users,
  Plus,
  Pencil,
  Eye,
  ArrowLeft,
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
  CreditCard
} from 'lucide-react';

import AdminNavbar from '../components/AdminNavbar';
import '../styles/AdminEvents.css';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'
).replace(/\/$/, '');

const emptyForm = {
  name: '',
  category: 'COMMUNITY WALK',
  description: '',
  promo_caption: '',
  event_date: '',
  event_time: '',
  location: 'Thika, Kenya',
  fee: '0',
  capacity: '',
  status: 'Draft'
};

function AdminEvents() {
  const navigate = useNavigate();

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const [posterFile, setPosterFile] = useState(null);
  const [posterPreview, setPosterPreview] = useState('');
  const [removePoster, setRemovePoster] = useState(false);

  const [selectedEvent, setSelectedEvent] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [registrationLoading, setRegistrationLoading] = useState(false);

  const [paymentSavingId, setPaymentSavingId] = useState(null);
  const [resendingTicketsId, setResendingTicketsId] = useState(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const [qrToken, setQrToken] = useState('');

  const token = localStorage.getItem('twc_member_token');

  const requestHeaders = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json'
  };

  // ==========================================
  // LOAD EVENTS
  // ==========================================

  const loadEvents = async () => {
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/events/admin`,
        { headers: requestHeaders }
      );

      const result = await response.json();

      if (response.status === 401 || response.status === 403) {
        navigate('/login', { replace: true });
        return;
      }

      if (!response.ok) {
        throw new Error(result.message || 'Unable to load events.');
      }

      setEvents(result.events || []);

    } catch (err) {
      setError(err.message || 'Unable to connect to the server.');

    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  useEffect(() => {
    return () => {
      if (posterPreview.startsWith('blob:')) {
        URL.revokeObjectURL(posterPreview);
      }
    };
  }, [posterPreview]);

  // ==========================================
  // FORM HANDLING
  // ==========================================

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value
    }));
  };

  const handlePosterChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Choose a JPG, PNG or WebP image.');
      event.target.value = '';
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      setError('The event poster must not exceed 8 MB.');
      event.target.value = '';
      return;
    }

    setError('');
    setPosterFile(file);
    setPosterPreview(URL.createObjectURL(file));
    setRemovePoster(false);
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setPosterFile(null);
    setPosterPreview('');
    setRemovePoster(false);
    setError('');
  };

  // ==========================================
  // CREATE / UPDATE EVENT
  // ==========================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    setSaving(true);
    setError('');
    setMessage('');

    const payload = new FormData();

    const eventValues = {
      ...form,
      fee: Number(form.fee),
      capacity: form.capacity === ''
        ? ''
        : Number(form.capacity)
    };

    Object.entries(eventValues).forEach(([key, value]) => {
      payload.append(key, value ?? '');
    });

    if (posterFile) {
      payload.append('poster', posterFile);
    }

    if (removePoster) {
      payload.append('remove_poster', 'true');
    }

    try {
      const url = editingId
        ? `${API_BASE_URL}/api/events/admin/${editingId}`
        : `${API_BASE_URL}/api/events/admin`;

      const response = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: payload
      });

      const result = await response.json();

      if (response.status === 401 || response.status === 403) {
        navigate('/login', { replace: true });
        return;
      }

      if (!response.ok) {
        throw new Error(result.message || 'Unable to save event.');
      }

      setMessage(result.message);
      resetForm();

      await loadEvents();

    } catch (err) {
      setError(err.message || 'Unable to save event.');

    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // EDIT EVENT
  // ==========================================

  const handleEdit = (event) => {
    setForm({
      name: event.name,
      category: event.category,
      description: event.description,
      promo_caption: event.promo_caption || '',
      event_date: event.event_date,
      event_time: event.event_time,
      location: event.location,
      fee: String(event.fee),
      capacity: event.capacity ?? '',
      status: event.status
    });

    setEditingId(event.id);
    setPosterFile(null);
    setPosterPreview(event.poster_url || '');
    setRemovePoster(false);
    setSelectedEvent(null);

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };

  // ==========================================
  // VIEW EVENT REGISTRATIONS
  // ==========================================

  const viewRegistrations = async (event) => {
    setSelectedEvent(event);
    setRegistrations([]);
    setRegistrationLoading(true);
    setError('');
    setMessage('');

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/events/admin/${event.id}/registrations`,
        { headers: requestHeaders }
      );

      const result = await response.json();

      if (response.status === 401 || response.status === 403) {
        navigate('/login', { replace: true });
        return;
      }

      if (!response.ok) {
        throw new Error(
          result.message || 'Unable to load registrations.'
        );
      }

      setRegistrations(result.registrations || []);

    } catch (err) {
      setError(err.message || 'Unable to load registrations.');

    } finally {
      setRegistrationLoading(false);
    }
  };

  // ==========================================
  // VERIFY EVENT PAYMENT
  // ==========================================

  const updatePaymentStatus = async (
    registration,
    paymentStatus
  ) => {
    const confirmationMessage = paymentStatus === 'Paid'
      ? `Confirm that payment ${registration.mpesa_transaction_code} has been received?`
      : paymentStatus === 'Rejected'
        ? `Reject payment ${registration.mpesa_transaction_code}?`
        : 'Return this payment to verification pending?';

    if (!window.confirm(confirmationMessage)) {
      return;
    }

    setPaymentSavingId(registration.id);
    setError('');
    setMessage('');

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/events/admin/registrations/${registration.id}/payment`,
        {
          method: 'PATCH',
          headers: requestHeaders,
          body: JSON.stringify({
            payment_status: paymentStatus
          })
        }
      );

      const result = await response.json();

      if (response.status === 401 || response.status === 403) {
        navigate('/login', { replace: true });
        return;
      }

      if (!response.ok) {
        throw new Error(
          result.message || 'Unable to update payment.'
        );
      }

      setMessage(result.message);

      // Update the selected registration immediately.
      setRegistrations((previous) =>
        previous.map((item) =>
          item.id === registration.id
            ? result.registration
            : item
        )
      );

      // Refresh event registration counts.
      await loadEvents();

    } catch (err) {
      setError(err.message || 'Unable to update payment.');

    } finally {
      setPaymentSavingId(null);
    }
  };

  // ==========================================
  // RESEND BOOKING TICKETS
  // ==========================================

  const resendTickets = async (registration) => {
    if (!window.confirm(
      `Resend the tickets for booking ${registration.booking_reference}?`
    )) {
      return;
    }

    setResendingTicketsId(registration.id);
    setError('');
    setMessage('');

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/events/admin/registrations/${registration.id}/resend-tickets`,
        {
          method: 'POST',
          headers: requestHeaders
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Unable to resend tickets.');
      }

      setMessage(result.message);
      await viewRegistrations(selectedEvent);

    } catch (err) {
      setError(err.message || 'Unable to resend tickets.');
    } finally {
      setResendingTicketsId(null);
    }
  };

  // ==========================================
  // CHECK IN ONE TICKET
  // ==========================================

  const checkInTicket = async (tokenValue = qrToken) => {
    const cleanToken = tokenValue.trim();

    if (!cleanToken) {
      setError('Enter or scan a ticket QR code first.');
      return;
    }

    setCheckingIn(true);
    setError('');
    setMessage('');

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/events/admin/tickets/check-in`,
        {
          method: 'POST',
          headers: requestHeaders,
          body: JSON.stringify({ qr_token: cleanToken })
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Ticket check-in failed.');
      }

      setMessage(result.message);
      setQrToken('');

      if (selectedEvent) {
        await viewRegistrations(selectedEvent);
      }
    } catch (err) {
      setError(err.message || 'Ticket check-in failed.');
    } finally {
      setCheckingIn(false);
    }
  };

  // ==========================================
  // PAYMENT STATUS DISPLAY
  // ==========================================

  const getPaymentClass = (status) => {
    switch (status) {
      case 'Paid':
        return 'paid';

      case 'Rejected':
        return 'rejected';

      case 'Verification Pending':
        return 'verification-pending';

      default:
        return 'not-required';
    }
  };

  return (
    <main className="admin-events-page">

      {/* HEADER */}

      <header className="admin-events-header">

        <button
          type="button"
          className="events-back-button"
          onClick={() => navigate('/admin-dashboard')}
        >
          <ArrowLeft size={18} />
          ADMIN DASHBOARD
        </button>

        <div>
          <span>THIKA WALKING CLUB</span>
          <h1>EVENT MANAGEMENT</h1>
          <p>Manage club walks, activities and registrations.</p>
        </div>

      </header>

      <AdminNavbar />

      <section className="admin-events-content">

        {error && (
          <div className="events-alert error">
            {error}
          </div>
        )}

        {message && (
          <div className="events-alert success">
            {message}
          </div>
        )}

        {/* =====================================
            EVENT FORM
        ===================================== */}

        <section className="event-form-card">

          <div className="events-section-heading">

            <div>
              <span>EVENT SETUP</span>
              <h2>
                {editingId ? 'Edit Event' : 'Create New Event'}
              </h2>
            </div>

            <CalendarDays size={30} />

          </div>

          <form
            onSubmit={handleSubmit}
            className="admin-event-form"
          >

            <label>
              Event Name

              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="e.g. TWC Community Walk"
                maxLength={150}
                required
              />
            </label>

            <label>
              Category

              <input
                name="category"
                value={form.category}
                onChange={handleChange}
                placeholder="e.g. COMMUNITY WALK"
                maxLength={80}
                required
              />
            </label>

            <label className="event-form-full">
              Description

              <textarea
                name="description"
                value={form.description}
                onChange={handleChange}
                placeholder="Describe the event and what participants should expect..."
                required
                rows={4}
              />
            </label>

            <label className="event-form-full">
              Promotional Caption

              <textarea
                name="promo_caption"
                value={form.promo_caption}
                onChange={handleChange}
                placeholder="Add a promotional announcement for this event..."
                maxLength={1000}
                rows={3}
              />

              <small>
                {form.promo_caption.length}/1000 characters
              </small>
            </label>

            <div className="event-poster-upload event-form-full">
              <label htmlFor="event-poster">
                Event Poster (JPG, PNG or WebP, maximum 8 MB)
              </label>

              <input
                id="event-poster"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePosterChange}
              />

              {posterPreview && (
                <div className="event-poster-preview">
                  <img
                    src={posterPreview}
                    alt="Event poster preview"
                  />

                  <button
                    type="button"
                    className="event-remove-poster-button"
                    onClick={() => {
                      setPosterFile(null);
                      setPosterPreview('');
                      setRemovePoster(Boolean(editingId));

                      const input = document.getElementById('event-poster');
                      if (input) input.value = '';
                    }}
                  >
                    REMOVE POSTER
                  </button>
                </div>
              )}

              {editingId && !posterPreview && !removePoster && (
                <small>
                  No poster selected. The existing poster will be kept
                  unless you upload a replacement.
                </small>
              )}

              {removePoster && (
                <small>
                  The existing poster will be removed when you save.
                </small>
              )}
            </div>

            <label>
              Event Date

              <input
                type="date"
                name="event_date"
                value={form.event_date}
                onChange={handleChange}
                required
              />
            </label>

            <label>
              Starting Time

              <input
                type="time"
                name="event_time"
                value={form.event_time}
                onChange={handleChange}
                required
              />
            </label>

            <label>
              Location

              <input
                name="location"
                value={form.location}
                onChange={handleChange}
                placeholder="Event location"
                maxLength={200}
                required
              />
            </label>

            <label>
              Fee (KSh)

              <input
                type="number"
                name="fee"
                value={form.fee}
                onChange={handleChange}
                min="0"
                step="0.01"
                required
              />
            </label>

            <label>
              Maximum Participants

              <input
                type="number"
                name="capacity"
                value={form.capacity}
                onChange={handleChange}
                min="1"
                placeholder="Leave blank for unlimited"
              />
            </label>

            <label>
              Event Status

              <select
                name="status"
                value={form.status}
                onChange={handleChange}
              >
                <option value="Draft">Draft</option>
                <option value="Published">Published</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </label>

            <div className="event-form-actions">

              <button
                type="submit"
                className="event-save-button"
                disabled={saving}
              >
                <Plus size={18} />

                {saving
                  ? 'SAVING...'
                  : editingId
                    ? 'SAVE CHANGES'
                    : 'CREATE EVENT'}
              </button>

              {editingId && (
                <button
                  type="button"
                  className="event-cancel-button"
                  onClick={resetForm}
                >
                  CANCEL EDITING
                </button>
              )}

            </div>

          </form>

        </section>

        {/* =====================================
            ALL EVENTS
        ===================================== */}

        <section className="admin-events-list">

          <div className="events-section-heading">

            <div>
              <span>CLUB ACTIVITIES</span>
              <h2>All Events</h2>
            </div>

            <button
              type="button"
              className="events-refresh-button"
              onClick={loadEvents}
              disabled={loading}
            >
              <RefreshCw size={17} />
              REFRESH
            </button>

          </div>

          {loading ? (

            <p className="events-empty">
              Loading events...
            </p>

          ) : events.length === 0 ? (

            <p className="events-empty">
              No events have been created yet.
            </p>

          ) : (

            <div className="admin-events-grid">

              {events.map((event) => (

                <article
                  className="admin-event-card"
                  key={event.id}
                >

                  <div className="admin-event-card-top">

                    <span className="admin-event-category">
                      {event.category}
                    </span>

                    <span
                      className={`event-status ${event.status.toLowerCase()}`}
                    >
                      {event.status}
                    </span>

                  </div>

                  <h3>{event.name}</h3>

                  <p className="admin-event-description">
                    {event.description}
                  </p>

                  <div className="admin-event-details">

                    <span>
                      <CalendarDays size={16} />
                      {event.event_date}
                    </span>

                    <span>
                      <MapPin size={16} />
                      {event.location}
                    </span>

                    <span>
                      <Users size={16} />
                      {event.registered_count}
                      {event.capacity
                        ? ` / ${event.capacity}`
                        : ''}
                      {' '}registered
                    </span>

                  </div>

                  <strong className="admin-event-fee">
                    {event.fee === 0
                      ? 'FREE'
                      : `KSh ${Number(event.fee).toLocaleString()}`}
                  </strong>

                  <div className="admin-event-actions">

                    <button
                      type="button"
                      onClick={() => handleEdit(event)}
                    >
                      <Pencil size={16} />
                      EDIT
                    </button>

                    <button
                      type="button"
                      onClick={() => viewRegistrations(event)}
                    >
                      <Eye size={16} />
                      REGISTRATIONS
                    </button>

                  </div>

                </article>

              ))}

            </div>

          )}

        </section>

        {/* =====================================
            EVENT REGISTRATIONS AND PAYMENTS
        ===================================== */}

        {selectedEvent && (

          <section className="event-registrations-panel">

            <div className="events-section-heading">

              <div>
                <span>PARTICIPANTS AND PAYMENTS</span>
                <h2>{selectedEvent.name}</h2>
              </div>

              <button
                type="button"
                className="event-cancel-button"
                onClick={() => {
                  setSelectedEvent(null);
                  setRegistrations([]);
                }}
              >
                CLOSE
              </button>

            </div>

            {registrationLoading ? (

              <p className="events-empty">
                Loading registrations...
              </p>

            ) : registrations.length === 0 ? (

              <p className="events-empty">
                No members have registered for this event yet.
              </p>

            ) : (

              <div className="event-registration-list">

                <form
                  className="admin-ticket-checkin"
                  onSubmit={(event) => {
                    event.preventDefault();
                    checkInTicket();
                  }}
                >
                  <h3> TICKET QR CHECK-IN </h3>
                  <p>Enter the decoded QR token to check in one ticket.</p>
                  <div className="admin-ticket-checkin-controls">
                    <input
                      type="text"
                      value={qrToken}
                      onChange={(event) => setQrToken(event.target.value)}
                      placeholder="Paste ticket QR token"
                      required
                    />
                    <button type="submit" disabled={checkingIn}>
                      {checkingIn ? 'CHECKING IN...' : 'CHECK IN TICKET'}
                    </button>
                  </div>
                </form>

                {registrations.map((registration) => (

                  <article
                    className="event-registration-item"
                    key={registration.id}
                  >

                    {/* MEMBER DETAILS */}

                    <div className="event-registration-member">

                      <h3>
                        {registration.member.full_name}
                      </h3>

                      <p>
                        {registration.member.email}
                      </p>

                      <p>
                        {registration.member.phone}
                      </p>

                    </div>

                    {/* REGISTRATION STATUS */}

                    <div className="event-registration-statuses">

                      <span
                        className={`registration-status ${
                          registration.status
                            .toLowerCase()
                            .replaceAll(' ', '-')
                        }`}
                      >
                        {registration.status}
                      </span>

                      <span
                        className={`event-payment-status ${getPaymentClass(
                          registration.payment_status
                        )}`}
                      >
                        {registration.payment_status}
                      </span>

                    </div>

                    {/* PAYMENT INFORMATION */}

                    {Number(registration.fee) > 0 && (

                      <div className="event-payment-details">

                        <h4>
                          <CreditCard size={17} />
                          M-PESA PAYMENT
                        </h4>

                        <p>
                          <strong>Transaction code:</strong>
                        </p>

                        <p className="event-transaction-code">
                          {registration.mpesa_transaction_code || 'Not provided'}
                        </p>

                        <p>
                          <strong>Amount:</strong>{' '}
                          KSh {Number(registration.total_amount ?? registration.fee).toLocaleString()}
                        </p>

                        <p>
                          <strong>Payment status:</strong>{' '}
                          {registration.payment_status}
                        </p>

                        {/* VERIFICATION ACTIONS */}

                        <div className="event-payment-actions">

                          {registration.payment_status !== 'Paid' && (

                            <>

                              <button
                                type="button"
                                className="event-mark-paid-button"
                                onClick={() =>
                                  updatePaymentStatus(
                                    registration,
                                    'Paid'
                                  )
                                }
                                disabled={
                                  paymentSavingId === registration.id ||
                                  !registration.mpesa_transaction_code
                                }
                              >
                                <CheckCircle size={16} />

                                {paymentSavingId === registration.id
                                  ? 'UPDATING...'
                                  : 'MARK AS PAID'}
                              </button>

                              <button
                                type="button"
                                className="event-reject-payment-button"
                                onClick={() =>
                                  updatePaymentStatus(
                                    registration,
                                    'Rejected'
                                  )
                                }
                                disabled={
                                  paymentSavingId === registration.id ||
                                  !registration.mpesa_transaction_code
                                }
                              >
                                <XCircle size={16} />
                                REJECT PAYMENT
                              </button>

                              {registration.payment_status === 'Rejected' && (

                                <button
                                  type="button"
                                  className="event-pending-payment-button"
                                  onClick={() =>
                                    updatePaymentStatus(
                                      registration,
                                      'Verification Pending'
                                    )
                                  }
                                  disabled={
                                    paymentSavingId === registration.id
                                  }
                                >
                                  <Clock size={16} />
                                  RETURN TO PENDING
                                </button>

                              )}

                            </>

                          )}

                          {registration.payment_status === 'Paid' && (

                            <span className="event-payment-confirmed">
                              <CheckCircle size={17} />
                              PAYMENT VERIFIED
                            </span>

                          )}

                        </div>

                      </div>

                    )}

                    {Number(registration.fee) === 0 && (

                      <div className="event-free-registration">
                        <CheckCircle size={17} />
                        FREE EVENT — NO PAYMENT REQUIRED
                      </div>

                    )}

                    {/* BOOKING AND TICKET DETAILS */}

                    <div className="admin-booking-ticket-details">
                      <h4>BOOKING DETAILS</h4>

                      <p>
                        <strong>Booking reference:</strong>{' '}
                        {registration.booking_reference || 'Not available'}
                      </p>

                      <p>
                        <strong>Tickets booked:</strong>{' '}
                        {registration.ticket_quantity || 1}
                      </p>

                      <p>
                        <strong>Total booking amount:</strong>{' '}
                        KSh {Number(
                          registration.total_amount ?? registration.fee ?? 0
                        ).toLocaleString()}
                      </p>

                      {Number(registration.fee) > 0 && (
                        <>
                          <h4>INDIVIDUAL TICKETS</h4>

                          {registration.payment_status === 'Paid' &&
                          registration.status === 'Registered' &&
                          registration.tickets?.length > 0 ? (
                            <>
                              <div className="admin-issued-ticket-list">
                                {registration.tickets.map((ticket) => (
                                  <div
                                    className="admin-issued-ticket"
                                    key={ticket.id}
                                  >
                                    {ticket.qr_code && (
                                      <img
                                        src={ticket.qr_code}
                                        alt={`QR code for ${ticket.ticket_number}`}
                                      />
                                    )}

                                    <div>
                                      <strong>{ticket.ticket_number}</strong>
                                      <span className={
                                        ticket.checked_in
                                          ? 'admin-ticket-checked-in'
                                          : 'admin-ticket-not-checked-in'
                                      }>
                                        {ticket.checked_in
                                          ? 'CHECKED IN'
                                          : 'NOT CHECKED IN'}
                                      </span>
                                      {ticket.checked_in_at && (
                                        <small>
                                          Checked in: {new Date(
                                            ticket.checked_in_at
                                          ).toLocaleString()}
                                        </small>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>

                              <button
                                type="button"
                                className="admin-resend-tickets-button"
                                onClick={() => resendTickets(registration)}
                                disabled={resendingTicketsId === registration.id}
                              >
                                <RefreshCw size={16} />
                                {resendingTicketsId === registration.id
                                  ? 'RESENDING...'
                                  : 'RESEND TICKET EMAIL'}
                              </button>
                            </>
                          ) : (
                            <p className="admin-no-tickets">
                              Tickets will be available after M-Pesa payment
                              has been verified.
                            </p>
                          )}
                        </>
                      )}
                    </div>

                  </article>

                ))}

              </div>

            )}

          </section>

        )}

      </section>

    </main>
  );
}

export default AdminEvents;