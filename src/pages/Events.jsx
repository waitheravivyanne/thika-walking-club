
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  CalendarDays,
  Clock,
  MapPin,
  Wallet,
  Users,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  Ticket,
  ChevronDown,
  ChevronUp,
  LogIn,
  UserPlus
} from 'lucide-react';

import '../styles/Events.css';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'
).replace(/\/$/, '');

function Events() {
  const location = useLocation();

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [registering, setRegistering] = useState(null);
  const [expandedEventId, setExpandedEventId] = useState(null);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [mpesaCodes, setMpesaCodes] = useState({});
  const [ticketQuantities, setTicketQuantities] = useState({});
  const [authRequiredEventId, setAuthRequiredEventId] = useState(null);

  // Read the current token on every render.
  const token = localStorage.getItem('twc_member_token');

  const loadEvents = async () => {
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/events/`);
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Unable to load events.');
      }

      setEvents(result.events || []);
    } catch (error) {
      setMessage(error.message || 'Unable to connect to the server.');
      setMessageType('error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  useEffect(() => {
    const eventId = new URLSearchParams(location.search).get('event');

    if (eventId) {
      setExpandedEventId(eventId);
    }
  }, [location.search]);

  const getQuantity = (eventId) => {
    const quantity = Number(ticketQuantities[eventId] || 1);

    if (!Number.isInteger(quantity)) return 1;

    return Math.min(10, Math.max(1, quantity));
  };

  const handleQuantityChange = (eventId, value) => {
    const quantity = Number(value);

    if (!Number.isInteger(quantity)) {
      setTicketQuantities(previous => ({
        ...previous,
        [eventId]: value
      }));
      return;
    }

    setTicketQuantities(previous => ({
      ...previous,
      [eventId]: Math.min(10, Math.max(1, quantity))
    }));
  };

  const handleRegistration = async (event) => {
    // Visitors without a login session must first become members.
    const currentToken = localStorage.getItem('twc_member_token');

    if (!currentToken) {
      setAuthRequiredEventId(String(event.id));
      setExpandedEventId(String(event.id));
      setMessage(
        'Please create a TWC membership account or log in before registering.'
      );
      setMessageType('error');
      return;
    }

    const isFree = Number(event.fee) === 0;
    const quantity = isFree ? 1 : getQuantity(event.id);

    const transactionCode = (
      mpesaCodes[event.id] || ''
    ).trim().toUpperCase();

    if (
      !isFree &&
      (!Number.isInteger(quantity) || quantity < 1 || quantity > 10)
    ) {
      setMessage('Please select between 1 and 10 tickets.');
      setMessageType('error');
      return;
    }

    if (!isFree && !transactionCode) {
      setMessage('Please enter your M-Pesa transaction code before booking.');
      setMessageType('error');
      return;
    }

    if (!isFree && transactionCode.length > 40) {
      setMessage('The M-Pesa transaction code cannot exceed 40 characters.');
      setMessageType('error');
      return;
    }

    setRegistering(event.id);
    setMessage('');

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/events/${event.id}/register`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${currentToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            ticket_quantity: quantity,
            mpesa_transaction_code: isFree ? '' : transactionCode
          })
        }
      );

      const result = await response.json();

      // An expired or invalid token requires the member to authenticate again.
      if (response.status === 401) {
        localStorage.removeItem('twc_member_token');
        localStorage.removeItem('twc_member');

        setAuthRequiredEventId(String(event.id));
        setExpandedEventId(String(event.id));

        setMessage(
          'Your login session has expired. Please log in again or create a TWC membership account to continue.'
        );
        setMessageType('error');
        return;
      }

      if (!response.ok) {
        throw new Error(
          result.message || 'Your booking could not be completed.'
        );
      }

      setMpesaCodes(previous => ({
        ...previous,
        [event.id]: ''
      }));

      setTicketQuantities(previous => ({
        ...previous,
        [event.id]: 1
      }));

      setMessage(
        result.message ||
        (
          isFree
            ? `Your booking for ${quantity} ticket(s) was successful.`
            : `Your booking for ${quantity} ticket(s) has been submitted for payment verification.`
        )
      );

      setMessageType('success');

      await loadEvents();
    } catch (error) {
      setMessage(error.message || 'Your booking could not be completed.');
      setMessageType('error');
    } finally {
      setRegistering(null);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Date to be announced';

    return new Date(`${dateString}T00:00:00`).toLocaleDateString(
      'en-KE',
      {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }
    );
  };

  const formatTime = (timeString) => {
    if (!timeString) return 'Time to be announced';

    const [hours, minutes] = timeString.split(':');
    const date = new Date();

    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString('en-KE', {
      hour: 'numeric',
      minute: '2-digit'
    });
  };

  const getPreview = (description) => {
    if (!description) return 'More event information coming soon.';

    const cleanDescription = description.trim();

    if (cleanDescription.length <= 125) {
      return cleanDescription;
    }

    return `${cleanDescription.slice(0, 125).trim()}...`;
  };

  return (
    <main className="events-page">

      <section className="events-hero">
        <span className="events-eyebrow">
          SAME FAMILY. DIFFERENT VIBES. ONE TWC.
        </span>

        <h1>
          TWC <span>EVENTS</span>
        </h1>

        <p>
          Let's move. Let's connect. Let's grow.
          Discover walks, fitness sessions and exciting experiences
          with the Thika Walking Club family.
        </p>
      </section>

      <section className="events-intro container">

        <div className="events-heading-row">
          <div>
            <h2>
              UPCOMING <span>EVENTS</span>
            </h2>

            <p>
              Find an event, bring your energy and be part of the movement.
            </p>
          </div>

          <button
            className="events-refresh-button"
            type="button"
            onClick={loadEvents}
            disabled={loading}
          >
            <RefreshCw size={17} />
            {loading ? 'LOADING...' : 'REFRESH'}
          </button>
        </div>

        <div className="events-free-note">
          <Wallet size={24} />

          <div>
            <strong>TWC WALKS REMAIN FREE!</strong>
            <p>
              Community walks remain free. Selected special events
              may have a participation fee.
            </p>
          </div>
        </div>

        {message && (
          <div
            className={`events-message ${messageType}`}
            role="status"
            aria-live="polite"
          >
            {messageType === 'success'
              ? <CheckCircle size={19} />
              : <AlertCircle size={19} />
            }
            <span>{message}</span>
          </div>
        )}

      </section>

      <section className="events-grid container">

        {loading ? (
          <div className="events-empty">
            Loading upcoming TWC events...
          </div>
        ) : events.length === 0 ? (
          <div className="events-empty">
            <CalendarDays size={45} />
            <h3>NO UPCOMING EVENTS JUST YET</h3>
            <p>
              New walks and activities will appear here once
              they are announced by Thika Walking Club.
            </p>
          </div>
        ) : (
          events.map(event => {
            const isFree = Number(event.fee) === 0;
            const quantity = isFree ? 1 : getQuantity(event.id);
            const unitFee = Number(event.fee) || 0;
            const totalAmount = unitFee * quantity;

            const isExpanded =
              String(expandedEventId) === String(event.id);

            const isFull =
              event.capacity !== null &&
              event.capacity !== undefined &&
              Number(event.registered_count) >= Number(event.capacity);

            const remainingCapacity =
              event.capacity !== null &&
              event.capacity !== undefined
                ? Math.max(
                    0,
                    Number(event.capacity) - Number(event.registered_count)
                  )
                : 10;

            const maximumQuantity = Math.min(10, remainingCapacity);

            const loginUrl = `/login?event=${encodeURIComponent(event.id)}`;
            const registerUrl = `/register?event=${encodeURIComponent(event.id)}`;

            const requiresAuthentication =
              !token || authRequiredEventId === String(event.id);

            return (
              <article
                className={`event-card ${isExpanded ? 'event-card-expanded' : ''}`}
                key={event.id}
              >

                {event.poster_url && (
                  <div className="event-public-poster">
                    <img
                      src={event.poster_url}
                      alt={`${event.name} event poster`}
                      loading="lazy"
                    />
                  </div>
                )}

                <div className="event-card-content">

                  <div className="event-card-top">
                    <span className="event-category">
                      {event.category || 'TWC EVENT'}
                    </span>

                    <span className={isFree ? 'event-free' : 'event-paid'}>
                      {isFree
                        ? 'FREE'
                        : `KSH ${unitFee.toLocaleString('en-KE')}`
                      }
                    </span>
                  </div>

                  <h3>{event.name}</h3>

                  <p className="event-description">
                    {isExpanded
                      ? event.description || 'More event information coming soon.'
                      : getPreview(event.description)
                    }
                  </p>

                  <div className="event-preview-details">
                    <p>
                      <CalendarDays size={17} />
                      <span>{formatDate(event.event_date)}</span>
                    </p>

                    <p>
                      <MapPin size={17} />
                      <span>{event.location || 'Location to be announced'}</span>
                    </p>
                  </div>

                  {isExpanded && (
                    <div className="event-expanded-content">

                      {event.promo_caption && (
                        <div className="event-promo-caption">
                          {event.promo_caption}
                        </div>
                      )}

                      <div className="event-details">
                        <p>
                          <Clock size={17} />
                          <span>{formatTime(event.event_time)}</span>
                        </p>

                        <p>
                          <Users size={17} />
                          <span>
                            {event.capacity
                              ? `${event.registered_count} / ${event.capacity} tickets booked`
                              : `${event.registered_count} tickets booked`
                            }
                          </span>
                        </p>
                      </div>

                      {!isFree && (
                        <div className="event-quantity-box">
                          <label htmlFor={`ticket-quantity-${event.id}`}>
                            <Ticket size={17} />
                            NUMBER OF TICKETS
                          </label>

                          <input
                            id={`ticket-quantity-${event.id}`}
                            type="number"
                            min="1"
                            max={maximumQuantity}
                            value={ticketQuantities[event.id] ?? 1}
                            onChange={(e) =>
                              handleQuantityChange(event.id, e.target.value)
                            }
                            disabled={isFull || registering === event.id}
                          />

                          <small>
                            You can book up to 10 tickets in one booking.
                            {event.capacity !== null &&
                            event.capacity !== undefined
                              ? ` ${remainingCapacity} ticket(s) currently available.`
                              : ''
                            }
                          </small>

                          <div className="event-total">
                            <span>TOTAL AMOUNT</span>
                            <strong>
                              KSH {totalAmount.toLocaleString('en-KE')}
                            </strong>
                          </div>
                        </div>
                      )}

                      {!isFree && (
                        <div className="event-payment">
                          <Wallet size={17} />
                          <span>
                            <strong>M-PESA BUY GOODS PAYMENT</strong>
                            <br />
                            Pay the total amount shown above using:
                            <br />
                            <strong>BUY GOODS TILL: 1874272</strong>
                            <br />
                            <strong>Business name: THIKA WALKING HUB</strong>
                            <br />
                            Keep your M-Pesa transaction confirmation.
                            Your payment will be verified by TWC.
                          </span>
                        </div>
                      )}

                      {!isFree && (
                        <div className="event-mpesa-input">
                          <label htmlFor={`mpesa-code-${event.id}`}>
                            M-PESA TRANSACTION CODE
                          </label>

                          <input
                            id={`mpesa-code-${event.id}`}
                            type="text"
                            value={mpesaCodes[event.id] || ''}
                            onChange={(e) => {
                              const value = e.target.value
                                .toUpperCase()
                                .replace(/\s/g, '');

                              setMpesaCodes(previous => ({
                                ...previous,
                                [event.id]: value
                              }));
                            }}
                            placeholder="Enter your M-Pesa code"
                            maxLength={40}
                            disabled={registering === event.id || isFull}
                          />

                          <small>
                            Enter the transaction code from your M-Pesa confirmation message.
                          </small>
                        </div>
                      )}

                      {isFull ? (
                        <button
                          className="event-action-button event-full-button"
                          type="button"
                          disabled
                        >
                          FULLY BOOKED
                        </button>
                      ) : requiresAuthentication ? (
                        <div className="event-auth-options">
                          <p>
                            <strong>MEMBERSHIP REQUIRED</strong>
                            <br />
                            Become a Thika Walking Club member to register
                            for this event. Already a member? Log in to continue.
                          </p>

                          <Link
                            className="event-action-button event-login-button"
                            to={loginUrl}
                          >
                            <LogIn size={18} />
                            LOG IN TO REGISTER
                          </Link>

                          <Link
                            className="event-action-button event-signup-button"
                            to={registerUrl}
                          >
                            <UserPlus size={18} />
                            CREATE TWC MEMBERSHIP
                          </Link>
                        </div>
                      ) : (
                        <button
                          className="event-action-button event-register-button"
                          type="button"
                          disabled={
                            registering === event.id ||
                            (!isFree && maximumQuantity < 1)
                          }
                          onClick={() => handleRegistration(event)}
                        >
                          {registering === event.id
                            ? 'SUBMITTING BOOKING...'
                            : isFree
                              ? 'REGISTER FOR FREE'
                              : 'SUBMIT BOOKING & PAYMENT'
                          }
                        </button>
                      )}

                    </div>
                  )}

                  <button
                    type="button"
                    className="event-read-more"
                    aria-expanded={isExpanded}
                    onClick={() => {
                      setExpandedEventId(
                        isExpanded ? null : String(event.id)
                      );
                    }}
                  >
                    {isExpanded ? (
                      <>
                        SHOW LESS <ChevronUp size={18} />
                      </>
                    ) : (
                      <>
                        READ MORE <ChevronDown size={18} />
                      </>
                    )}
                  </button>

                </div>
              </article>
            );
          })
        )}

      </section>

      <section className="events-bottom">
        <h2>LET'S MOVE. LET'S CONNECT. LET'S GROW.</h2>
        <p>Be part of the TWC experience.</p>
      </section>

    </main>
  );
}

export default Events;
