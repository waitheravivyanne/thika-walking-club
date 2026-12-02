
import base64
import html
import io
import os
import secrets

from datetime import date, datetime, time, timezone
from decimal import Decimal, InvalidOperation

import qrcode

from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from extensions import db
from models import Event, EventRegistration, EventTicket, Member
from auth_utils import admin_required
from email_service import send_email
from werkzeug.utils import secure_filename
from cloudinary_storage import upload_image, delete_image


events_bp = Blueprint("events", __name__)

MAX_TICKETS_PER_BOOKING = 10


ALLOWED_POSTER_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
MAX_POSTER_SIZE = 8 * 1024 * 1024


def save_event_poster(file):
    if not file or not file.filename:
        return None, None

    filename = secure_filename(file.filename)

    if (
        not filename
        or "." not in filename
        or filename.rsplit(".", 1)[1].lower()
        not in ALLOWED_POSTER_EXTENSIONS
    ):
        return None, "Only JPG, JPEG, PNG and WEBP posters are allowed."

    file.seek(0, os.SEEK_END)
    size = file.tell()
    file.seek(0)

    if size == 0:
        return None, "The selected poster is empty."

    if size > MAX_POSTER_SIZE:
        return None, "The event poster must not exceed 8 MB."

    try:
        uploaded = upload_image(
            file,
            folder="thika-walking-club/event-posters"
        )

        return {
            "poster_url": uploaded["secure_url"],
            "poster_public_id": uploaded["public_id"]
        }, None

    except Exception:
        current_app.logger.exception("Event poster upload failed.")
        return None, "Unable to upload the event poster. Please try again."


def cleanup_event_poster(public_id):
    if not public_id:
        return

    try:
        delete_image(public_id)
    except Exception:
        current_app.logger.exception(
            "Unable to delete an event poster from Cloudinary."
        )


def event_request_data():
    if request.mimetype == "multipart/form-data":
        return request.form

    return request.get_json(silent=True) or {}


def validate_promo_caption(value):
    if value is None:
        return ""

    if not isinstance(value, str):
        raise ValueError("The promotional caption must be text.")

    caption = value.strip()

    if len(caption) > 1000:
        raise ValueError(
            "The promotional caption must not exceed 1,000 characters."
        )

    return caption



# ==========================================
# QR CODE HELPERS
# ==========================================

def qr_png_bytes(value):
    image = qrcode.make(value)
    output = io.BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


def qr_data_uri(value):
    encoded = base64.b64encode(
        qr_png_bytes(value)
    ).decode("ascii")

    return f"data:image/png;base64,{encoded}"


# ==========================================
# TICKET SERIALIZATION
# ==========================================

def ticket_data(ticket):
    return {
        "id": ticket.id,
        "ticket_number": ticket.ticket_number,
        "qr_code": qr_data_uri(ticket.qr_token),
        "checked_in": ticket.checked_in,
        "checked_in_at": (
            ticket.checked_in_at.isoformat()
            if ticket.checked_in_at else None
        ),
        "created_at": (
            ticket.created_at.isoformat()
            if ticket.created_at else None
        )
    }


# ==========================================
# EVENT SERIALIZATION
# ==========================================

def event_data(event):
    registered_count = sum(
        registration.ticket_quantity or 0
        for registration in event.registrations
        if (
            registration.status in [
                "Registered",
                "Pending Payment"
            ]
            and registration.payment_status != "Rejected"
        )
    )

    return {
        "id": event.id,
        "name": event.name,
        "category": event.category,
        "description": event.description,
        "event_date": event.event_date.isoformat(),
        "event_time": event.event_time.strftime("%H:%M"),
        "location": event.location,
        "fee": float(event.fee),
        "capacity": event.capacity,
        "status": event.status,
        "poster_url": event.poster_url,
        "promo_caption": event.promo_caption,
        "registered_count": registered_count
    }


# ==========================================
# REGISTRATION SERIALIZATION
# ==========================================

def paid_ticket_registration(registration):
    """Tickets are valid only for confirmed, paid events."""
    try:
        event_fee = Decimal(str(registration.event.fee))
    except (TypeError, ValueError, InvalidOperation):
        return False

    return (
        event_fee > 0
        and registration.status == "Registered"
        and registration.payment_status == "Paid"
    )


def registration_data(registration):
    member = registration.member

    return {
        "id": registration.id,
        "event_id": registration.event_id,
        "event_name": registration.event.name,
        "event_date": registration.event.event_date.isoformat(),
        "event_time": registration.event.event_time.strftime("%H:%M"),
        "location": registration.event.location,
        "fee": float(registration.event.fee),
        "booking_reference": registration.booking_reference,
        "ticket_quantity": registration.ticket_quantity,
        "total_amount": float(registration.total_amount),
        "status": registration.status,
        "payment_status": registration.payment_status,
        "mpesa_transaction_code": registration.mpesa_transaction_code,
        "tickets_email_sent_at": (
            registration.tickets_email_sent_at.isoformat()
            if registration.tickets_email_sent_at else None
        ),
        "created_at": (
            registration.created_at.isoformat()
            if registration.created_at else None
        ),
        "tickets": (
            [
                ticket_data(ticket)
                for ticket in sorted(
                    registration.tickets,
                    key=lambda item: item.ticket_number
                )
            ]
            if paid_ticket_registration(registration)
            else []
        ),
        "member": {
            "id": member.id if member else None,
            "full_name": member.full_name if member else "Former Member",
            "email": member.email if member else None,
            "phone": member.phone if member else None
        }
    }


# ==========================================
# EVENT DATA VALIDATION
# ==========================================

def validate_event_data(data):

    name = data.get("name")
    category = data.get("category")
    description = data.get("description")
    location = data.get("location")

    if not all(
        isinstance(value, str) and value.strip()
        for value in [
            name,
            category,
            description,
            location
        ]
    ):
        raise ValueError(
            "Name, category, description and location are required."
        )

    try:
        event_date = date.fromisoformat(
            data.get("event_date", "")
        )

        event_time = time.fromisoformat(
            data.get("event_time", "")
        )

        fee = Decimal(
            str(data.get("fee", 0))
        )

    except (ValueError, TypeError, InvalidOperation):
        raise ValueError(
            "Enter a valid event date, time and fee."
        )

    if not fee.is_finite() or fee < 0:
        raise ValueError(
            "Event fee cannot be negative."
        )

    capacity = data.get("capacity")

    if capacity in [None, ""]:
        capacity = None

    else:
        try:
            capacity = int(capacity)

        except (ValueError, TypeError):
            raise ValueError(
                "Capacity must be a whole number."
            )

        if capacity < 1:
            raise ValueError(
                "Capacity must be greater than zero."
            )

    status = data.get("status", "Draft")

    if status not in [
        "Draft",
        "Published",
        "Cancelled"
    ]:
        raise ValueError(
            "Invalid event status."
        )

    return {
        "name": name.strip(),
        "category": category.strip(),
        "description": description.strip(),
        "event_date": event_date,
        "event_time": event_time,
        "location": location.strip(),
        "fee": fee,
        "capacity": capacity,
        "status": status
    }


# ==========================================
# TICKET QUANTITY VALIDATION
# ==========================================

def validate_ticket_quantity(value):

    if isinstance(value, bool):
        raise ValueError(
            "Ticket quantity must be a whole number."
        )

    if isinstance(value, str):
        if not value.strip().isdigit():
            raise ValueError(
                "Ticket quantity must be a whole number."
            )

        quantity = int(value.strip())

    elif isinstance(value, int):
        quantity = value

    else:
        raise ValueError(
            "Ticket quantity must be a whole number."
        )

    if quantity < 1 or quantity > MAX_TICKETS_PER_BOOKING:
        raise ValueError(
            f"You can book between 1 and "
            f"{MAX_TICKETS_PER_BOOKING} tickets."
        )

    return quantity


# ==========================================
# TICKET CREATION
# ==========================================

def ensure_tickets_exist(registration):
    """
    Create only missing tickets for confirmed paid events.

    The caller controls the database transaction.
    Existing ticket numbers and QR tokens are preserved.
    """

    if not paid_ticket_registration(registration):
        return []

    existing_numbers = {
        ticket.ticket_number
        for ticket in registration.tickets
    }

    for sequence in range(
        1,
        registration.ticket_quantity + 1
    ):

        ticket_number = (
            f"TWC-T{registration.id:08d}-{sequence:02d}"
        )

        if ticket_number in existing_numbers:
            continue

        ticket = EventTicket(
            registration_id=registration.id,
            ticket_number=ticket_number,
            qr_token=secrets.token_urlsafe(32),
            checked_in=False
        )

        registration.tickets.append(ticket)
        db.session.add(ticket)

    db.session.flush()

    return registration.tickets


# ==========================================
# TICKET EMAIL DELIVERY
# ==========================================

def send_registration_tickets(registration):
    """
    Send one email containing all tickets and QR images.

    This function does not commit the database transaction.

    The caller saves tickets_email_sent_at after successful
    email delivery.
    """

    if not paid_ticket_registration(registration):
        return False

    if registration.tickets_email_sent_at:
        return True

    member = registration.member

    if not member or not member.email:
        return False

    tickets = sorted(
        registration.tickets,
        key=lambda item: item.ticket_number
    )

    if len(tickets) < registration.ticket_quantity:
        return False

    event = registration.event

    ticket_rows = []
    attachments = []

    for ticket in tickets:

        ticket_rows.append(
            f"""
            <div style="padding:15px;margin:12px 0;
                        border:1px solid #dce8dd;border-radius:8px;">
                <h3>{html.escape(ticket.ticket_number)}</h3>
                <p>Present this QR code at event check-in.</p>
            </div>
            """
        )

        image_content = base64.b64encode(
            qr_png_bytes(ticket.qr_token)
        ).decode("ascii")

        attachments.append({
            "content": image_content,
            "name": f"{ticket.ticket_number}.png"
        })

    safe_name = html.escape(
        member.full_name or "TWC Member"
    )

    safe_event = html.escape(event.name)
    safe_location = html.escape(event.location)

    content = f"""
    <div style="font-family:Arial,sans-serif;color:#17251a;
                max-width:650px;margin:auto;">

        <h2 style="color:#005C24;">Thika Walking Club</h2>

        <h3>Your event tickets are ready!</h3>

        <p>Hello {safe_name},</p>

        <p>Your booking has been confirmed.</p>

        <p><strong>Event:</strong> {safe_event}</p>

        <p><strong>Date:</strong>
           {event.event_date.isoformat()}</p>

        <p><strong>Time:</strong>
           {event.event_time.strftime("%H:%M")}</p>

        <p><strong>Location:</strong> {safe_location}</p>

        <p><strong>Booking reference:</strong>
           {html.escape(registration.booking_reference)}</p>

        <p><strong>Tickets:</strong>
           {registration.ticket_quantity}</p>

        <p><strong>Total:</strong>
           Ksh {float(registration.total_amount):,.2f}</p>

        <h3>Your individual tickets</h3>

        {''.join(ticket_rows)}

        <p>Your QR codes are attached to this email.
        Each ticket can be checked in separately.</p>

        <p>Thank you for being part of TWC!</p>

        <p><strong>TWC TO THE WORLD!</strong></p>

    </div>
    """

    try:
        sent = send_email(
            member.email,
            f"Your TWC Tickets - {event.name}",
            content,
            attachments=attachments
        )

        return bool(sent)

    except Exception:
        return False


# ==========================================
# PUBLIC: GET PUBLISHED EVENTS
# ==========================================

@events_bp.route("/", methods=["GET"])
def get_published_events():

    today = date.today()

    events = Event.query.filter(
        Event.status == "Published",
        Event.event_date >= today
    ).order_by(
        Event.event_date.asc(),
        Event.event_time.asc()
    ).all()

    return jsonify({
        "status": "success",
        "events": [
            event_data(event)
            for event in events
        ]
    }), 200


# ==========================================
# MEMBER: REGISTER FOR EVENT
# ==========================================

@events_bp.route(
    "/<int:event_id>/register",
    methods=["POST"]
)
@jwt_required()
def register_for_event(event_id):

    member_id = get_jwt_identity()
    data = request.get_json(silent=True) or {}

    try:
        member = db.session.get(
            Member,
            int(member_id)
        )

    except (ValueError, TypeError):
        member = None

    if (
        not member
        or not member.is_active
        or member.role != "member"
    ):
        return jsonify({
            "status": "error",
            "message": "An active member account is required."
        }), 403

    # Lock the event while checking capacity and creating a booking.
    event = Event.query.filter_by(
        id=event_id
    ).with_for_update().first()

    if not event or event.status != "Published":
        return jsonify({
            "status": "error",
            "message": "This event is not available for registration."
        }), 404

    if event.event_date < date.today():
        return jsonify({
            "status": "error",
            "message": "Registration for this event has closed."
        }), 409

    try:
        quantity = validate_ticket_quantity(
            data.get("ticket_quantity", 1)
        )

    except ValueError as error:
        return jsonify({
            "status": "error",
            "message": str(error)
        }), 400

    is_free = Decimal(str(event.fee)) == 0

    # Free events allow only one registration per member.
    if is_free:
        quantity = 1

        existing_registration = EventRegistration.query.filter_by(
            event_id=event.id,
            member_id=member.id
        ).first()

        if existing_registration:
            return jsonify({
                "status": "error",
                "message": (
                    "You have already registered for this free event. "
                    "Each member can register only once."
                )
            }), 409

    raw_code = data.get(
        "mpesa_transaction_code",
        ""
    )

    if not isinstance(raw_code, str):
        return jsonify({
            "status": "error",
            "message": "Invalid M-Pesa transaction code."
        }), 400

    transaction_code = raw_code.strip().upper()

    if not is_free:

        if not transaction_code:
            return jsonify({
                "status": "error",
                "message": "Please enter your M-Pesa transaction code."
            }), 400

        if len(transaction_code) > 40:
            return jsonify({
                "status": "error",
                "message": (
                    "M-Pesa transaction code cannot exceed 40 characters."
                )
            }), 400

    # Rejected bookings do not occupy event capacity.
    active_tickets = db.session.query(
        func.coalesce(
            func.sum(EventRegistration.ticket_quantity),
            0
        )
    ).filter(
        EventRegistration.event_id == event_id,
        EventRegistration.status.in_([
            "Registered",
            "Pending Payment"
        ]),
        EventRegistration.payment_status != "Rejected"
    ).scalar()

    if (
        event.capacity is not None
        and active_tickets + quantity > event.capacity
    ):
        remaining = max(
            event.capacity - active_tickets,
            0
        )

        return jsonify({
            "status": "error",
            "message": (
                f"Not enough tickets are available. "
                f"Only {remaining} ticket(s) remain."
            )
        }), 409

    total_amount = Decimal(str(event.fee)) * quantity

    registration = EventRegistration(
        event_id=event.id,
        member_id=member.id,
        booking_reference=(
            f"TWC-B{secrets.token_hex(8).upper()}"
        ),
        ticket_quantity=quantity,
        total_amount=total_amount,
        status=(
            "Registered"
            if is_free
            else "Pending Payment"
        ),
        mpesa_transaction_code=(
            None if is_free else transaction_code
        ),
        payment_status=(
            "Not Required"
            if is_free
            else "Verification Pending"
        )
    )

    try:
        db.session.add(registration)
        db.session.flush()

        # Free bookings are confirmed without issuing paid-event tickets.
        # Paid bookings remain pending until an administrator verifies payment.
        db.session.commit()

        message = (
            "Your free event registration is confirmed. "
            "No paid-event ticket is required."
            if is_free
            else (
                "Your booking has been recorded. Your M-Pesa payment "
                "is awaiting verification by TWC. Tickets will be issued "
                "after payment is confirmed."
            )
        )

        return jsonify({
            "status": "success",
            "message": message,
            "registration": registration_data(registration)
        }), 201

    except IntegrityError:
        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": "A booking conflict occurred. Please try again."
        }), 409

    except SQLAlchemyError:
        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": "Unable to complete registration."
        }), 500


# ==========================================
# ADMIN: GET ALL EVENTS
# ==========================================

@events_bp.route("/admin", methods=["GET"])
@admin_required()
def get_all_events():

    events = Event.query.order_by(
        Event.event_date.desc(),
        Event.created_at.desc()
    ).all()

    return jsonify({
        "status": "success",
        "events": [
            event_data(event)
            for event in events
        ]
    }), 200


# ==========================================
# ADMIN: CREATE EVENT
# ==========================================

@events_bp.route("/admin", methods=["POST"])
@admin_required()
def create_event():

    data = event_request_data()
    uploaded_public_id = None

    try:
        values = validate_event_data(data)
        promo_caption = validate_promo_caption(
            data.get("promo_caption", "")
        )

        poster, upload_error = save_event_poster(
            request.files.get("poster")
        )

        if upload_error:
            return jsonify({
                "status": "error",
                "message": upload_error
            }), 400

        event = Event(
            **values,
            promo_caption=promo_caption
        )

        if poster:
            event.poster_url = poster["poster_url"]
            event.poster_public_id = poster["poster_public_id"]
            uploaded_public_id = poster["poster_public_id"]

        db.session.add(event)
        db.session.commit()

        return jsonify({
            "status": "success",
            "message": "Event created successfully.",
            "event": event_data(event)
        }), 201

    except ValueError as error:
        db.session.rollback()
        if uploaded_public_id:
            cleanup_event_poster(uploaded_public_id)

        return jsonify({
            "status": "error",
            "message": str(error)
        }), 400

    except SQLAlchemyError:
        db.session.rollback()
        if uploaded_public_id:
            cleanup_event_poster(uploaded_public_id)

        current_app.logger.exception("Unable to create event.")

        return jsonify({
            "status": "error",
            "message": "Unable to create event."
        }), 500


# ==========================================
# ADMIN: UPDATE EVENT
# ==========================================

@events_bp.route(
    "/admin/<int:event_id>",
    methods=["PUT"]
)
@admin_required()
def update_event(event_id):

    event = db.session.get(Event, event_id)

    if not event:
        return jsonify({
            "status": "error",
            "message": "Event not found."
        }), 404

    data = event_request_data()

    uploaded_public_id = None
    old_public_id = event.poster_public_id

    try:
        values = validate_event_data(data)
        promo_caption = validate_promo_caption(
            data.get("promo_caption", event.promo_caption or "")
        )

        new_poster, upload_error = save_event_poster(
            request.files.get("poster")
        )

        if upload_error:
            return jsonify({
                "status": "error",
                "message": upload_error
            }), 400

        remove_poster = str(
            data.get("remove_poster", "")
        ).lower() in {"true", "1", "yes"}

        if new_poster and remove_poster:
            cleanup_event_poster(new_poster["poster_public_id"])

            return jsonify({
                "status": "error",
                "message": "Choose either a new poster or poster removal."
            }), 400

        for key, value in values.items():
            setattr(event, key, value)

        event.promo_caption = promo_caption

        if new_poster:
            event.poster_url = new_poster["poster_url"]
            event.poster_public_id = new_poster["poster_public_id"]
            uploaded_public_id = new_poster["poster_public_id"]

        elif remove_poster:
            event.poster_url = None
            event.poster_public_id = None

        db.session.commit()

        if (
            (new_poster or remove_poster)
            and old_public_id
            and old_public_id != event.poster_public_id
        ):
            cleanup_event_poster(old_public_id)

        return jsonify({
            "status": "success",
            "message": "Event updated successfully.",
            "event": event_data(event)
        }), 200

    except ValueError as error:
        db.session.rollback()

        if uploaded_public_id:
            cleanup_event_poster(uploaded_public_id)

        return jsonify({
            "status": "error",
            "message": str(error)
        }), 400

    except SQLAlchemyError:
        db.session.rollback()

        if uploaded_public_id:
            cleanup_event_poster(uploaded_public_id)

        current_app.logger.exception("Unable to update event.")

        return jsonify({
            "status": "error",
            "message": "Unable to update event."
        }), 500


# ==========================================
# ADMIN: VIEW EVENT REGISTRATIONS
# ==========================================

@events_bp.route(
    "/admin/<int:event_id>/registrations",
    methods=["GET"]
)
@admin_required()
def get_event_registrations(event_id):

    event = db.session.get(
        Event,
        event_id
    )

    if not event:
        return jsonify({
            "status": "error",
            "message": "Event not found."
        }), 404

    registrations = EventRegistration.query.filter_by(
        event_id=event_id
    ).order_by(
        EventRegistration.created_at.desc()
    ).all()

    return jsonify({
        "status": "success",
        "event": event_data(event),
        "registrations": [
            registration_data(registration)
            for registration in registrations
        ]
    }), 200


# ==========================================
# ADMIN: VERIFY EVENT REGISTRATION PAYMENT
# ==========================================

@events_bp.route(
    "/admin/registrations/<int:registration_id>/payment",
    methods=["PATCH"]
)
@admin_required()
def update_event_registration_payment(registration_id):

    registration = EventRegistration.query.filter_by(
        id=registration_id
    ).with_for_update().first()

    if not registration:
        return jsonify({
            "status": "error",
            "message": "Registration not found."
        }), 404

    data = request.get_json(silent=True) or {}
    payment_status = data.get("payment_status")

    allowed_statuses = [
        "Paid",
        "Rejected",
        "Verification Pending"
    ]

    if payment_status not in allowed_statuses:
        return jsonify({
            "status": "error",
            "message": "Invalid payment status."
        }), 400

    if Decimal(str(registration.event.fee)) == 0:
        return jsonify({
            "status": "error",
            "message": (
                "Free event registrations do not require payment verification."
            )
        }), 409

    if not registration.mpesa_transaction_code:
        return jsonify({
            "status": "error",
            "message": (
                "This registration has no M-Pesa transaction code."
            )
        }), 400

    try:
        registration.payment_status = payment_status

        if payment_status == "Paid":
            registration.status = "Registered"

            # Create any missing tickets in the same transaction
            # as the payment status update.
            ensure_tickets_exist(registration)

        else:
            registration.status = "Pending Payment"

        # Commit payment status and ticket records first.
        db.session.commit()

        email_sent = True

        if payment_status == "Paid":
            email_sent = send_registration_tickets(
                registration
            )

            if email_sent:
                registration.tickets_email_sent_at = (
                    datetime.now(timezone.utc)
                )

                try:
                    db.session.commit()
                except SQLAlchemyError:
                    db.session.rollback()

        message = (
            "Payment marked as paid. Tickets have been issued."
            if payment_status == "Paid"
            else (
                "Payment marked as rejected."
                if payment_status == "Rejected"
                else "Payment returned to verification pending."
            )
        )

        if payment_status == "Paid" and not email_sent:
            message += (
                " Tickets are available in the member dashboard, "
                "but the email could not be sent."
            )

        return jsonify({
            "status": "success",
            "message": message,
            "registration": registration_data(registration)
        }), 200

    except SQLAlchemyError:
        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": "Unable to update payment status."
        }), 500


# ==========================================
# ADMIN: RESEND TICKET EMAIL
# ==========================================

@events_bp.route(
    "/admin/registrations/<int:registration_id>/resend-tickets",
    methods=["POST"]
)
@admin_required()
def resend_registration_tickets(registration_id):

    registration = EventRegistration.query.filter_by(
        id=registration_id
    ).with_for_update().first()

    if not registration:
        return jsonify({
            "status": "error",
            "message": "Registration not found."
        }), 404

    if not paid_ticket_registration(registration):
        return jsonify({
            "status": "error",
            "message": "Tickets are not available for this booking."
        }), 409

    try:
        # Preserve existing ticket numbers and QR tokens.
        ensure_tickets_exist(registration)

        # Clear the timestamp because this is an intentional resend.
        registration.tickets_email_sent_at = None

        db.session.commit()

        sent = send_registration_tickets(
            registration
        )

        if not sent:
            return jsonify({
                "status": "error",
                "message": "Unable to send the ticket email."
            }), 502

        registration.tickets_email_sent_at = (
            datetime.now(timezone.utc)
        )

        db.session.commit()

        return jsonify({
            "status": "success",
            "message": "Ticket email sent successfully.",
            "registration": registration_data(registration)
        }), 200

    except SQLAlchemyError:
        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": "Unable to resend ticket email."
        }), 500


# ==========================================
# ADMIN: CHECK IN INDIVIDUAL TICKET
# ==========================================

@events_bp.route(
    "/admin/tickets/check-in",
    methods=["POST"]
)
@admin_required()
def check_in_ticket():

    data = request.get_json(silent=True) or {}
    qr_token = data.get("qr_token")

    if not isinstance(qr_token, str) or not qr_token.strip():
        return jsonify({
            "status": "error",
            "message": "A valid QR ticket token is required."
        }), 400

    try:
        # Lock the ticket before checking or changing its status.
        ticket = EventTicket.query.filter_by(
            qr_token=qr_token.strip()
        ).with_for_update().first()

        if not ticket:
            return jsonify({
                "status": "error",
                "message": (
                    "Ticket not found. Please check the QR code."
                )
            }), 404

        registration = ticket.registration

        if not paid_ticket_registration(registration):
            return jsonify({
                "status": "error",
                "message": (
                    "This booking is not confirmed for entry."
                )
            }), 409

        if ticket.checked_in:
            return jsonify({
                "status": "error",
                "message": (
                    "This ticket has already been checked in."
                ),
                "ticket": ticket_data(ticket)
            }), 409

        ticket.checked_in = True
        ticket.checked_in_at = datetime.now(timezone.utc)

        db.session.commit()

        return jsonify({
            "status": "success",
            "message": "Ticket checked in successfully.",
            "ticket": ticket_data(ticket),
            "booking_reference": registration.booking_reference,
            "event_name": registration.event.name,
            "member_name": (
                registration.member.full_name
                if registration.member
                else "Former Member"
            )
        }), 200

    except SQLAlchemyError:
        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": "Unable to check in this ticket."
        }), 500


# ==========================================
# MEMBER: VIEW MY REGISTRATIONS AND TICKETS
# ==========================================

@events_bp.route(
    "/my-registrations",
    methods=["GET"]
)
@jwt_required()
def get_my_registrations():

    member_id = get_jwt_identity()

    try:
        member = db.session.get(
            Member,
            int(member_id)
        )

    except (ValueError, TypeError):
        member = None

    if (
        not member
        or not member.is_active
        or member.role != "member"
    ):
        return jsonify({
            "status": "error",
            "message": "Active member account required."
        }), 403

    registrations = EventRegistration.query.filter_by(
        member_id=member.id
    ).order_by(
        EventRegistration.created_at.desc()
    ).all()

    return jsonify({
        "status": "success",
        "registrations": [
            registration_data(registration)
            for registration in registrations
        ]
    }), 200
