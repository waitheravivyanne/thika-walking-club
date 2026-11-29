"""Add multi-ticket event bookings and QR tickets.

Revision ID: 1ea768e9f20c
Revises: a55729b3ea31
"""

import secrets
from datetime import datetime, timezone

from alembic import op
import sqlalchemy as sa


revision = "1ea768e9f20c"
down_revision = "a55729b3ea31"
branch_labels = None
depends_on = None


def upgrade():
    # Add booking fields as nullable first so existing records survive.
    with op.batch_alter_table("event_registrations") as batch_op:
        batch_op.add_column(
            sa.Column("booking_reference", sa.String(40), nullable=True)
        )
        batch_op.add_column(
            sa.Column("ticket_quantity", sa.Integer(), nullable=True)
        )
        batch_op.add_column(
            sa.Column("total_amount", sa.Numeric(10, 2), nullable=True)
        )
        batch_op.add_column(
            sa.Column("tickets_email_sent_at", sa.DateTime(timezone=True), nullable=True)
        )

        batch_op.drop_constraint(
            "uq_event_member_registration",
            type_="unique"
        )

    # Create the individual ticket table.
    op.create_table(
        "event_tickets",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("registration_id", sa.Integer(), nullable=False),
        sa.Column("ticket_number", sa.String(40), nullable=False),
        sa.Column("qr_token", sa.String(100), nullable=False),
        sa.Column(
            "checked_in",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false()
        ),
        sa.Column("checked_in_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["registration_id"],
            ["event_registrations.id"]
        ),
        sa.UniqueConstraint("ticket_number"),
        sa.UniqueConstraint("qr_token")
    )

    bind = op.get_bind()

    registrations = bind.execute(
        sa.text("""
            SELECT
                r.id,
                r.event_id,
                r.status,
                r.payment_status,
                e.fee
            FROM event_registrations r
            JOIN events e ON e.id = r.event_id
            ORDER BY r.id
        """)
    ).mappings().all()

    now = datetime.now(timezone.utc)

    for registration in registrations:
        registration_id = registration["id"]
        event_id = registration["event_id"]
        fee = registration["fee"] or 0

        booking_reference = f"TWC-B{registration_id:08d}"

        bind.execute(
            sa.text("""
                UPDATE event_registrations
                SET booking_reference = :booking_reference,
                    ticket_quantity = 1,
                    total_amount = :total_amount
                WHERE id = :registration_id
            """),
            {
                "booking_reference": booking_reference,
                "total_amount": fee,
                "registration_id": registration_id
            }
        )

        # Issue one ticket for each previously confirmed registration.
        eligible = (
            registration["status"] == "Registered"
            and registration["payment_status"] in ("Not Required", "Paid")
        )

        if eligible:
            ticket_number = f"TWC-T{registration_id:08d}-01"
            qr_token = secrets.token_urlsafe(32)

            bind.execute(
                sa.text("""
                    INSERT INTO event_tickets (
                        registration_id,
                        ticket_number,
                        qr_token,
                        checked_in,
                        created_at
                    )
                    VALUES (
                        :registration_id,
                        :ticket_number,
                        :qr_token,
                        FALSE,
                        :created_at
                    )
                """),
                {
                    "registration_id": registration_id,
                    "ticket_number": ticket_number,
                    "qr_token": qr_token,
                    "created_at": now
                }
            )

    # Enforce mandatory booking fields after backfilling old records.
    with op.batch_alter_table("event_registrations") as batch_op:
        batch_op.alter_column(
            "booking_reference",
            existing_type=sa.String(40),
            nullable=False
        )
        batch_op.alter_column(
            "ticket_quantity",
            existing_type=sa.Integer(),
            nullable=False
        )
        batch_op.alter_column(
            "total_amount",
            existing_type=sa.Numeric(10, 2),
            nullable=False
        )
        batch_op.create_unique_constraint(
            "uq_event_registration_booking_reference",
            ["booking_reference"]
        )


def downgrade():
    bind = op.get_bind()

    # Do not silently discard repeat bookings during a downgrade.
    duplicate = bind.execute(
        sa.text("""
            SELECT event_id, member_id
            FROM event_registrations
            WHERE member_id IS NOT NULL
            GROUP BY event_id, member_id
            HAVING COUNT(*) > 1
            LIMIT 1
        """)
    ).first()

    if duplicate:
        raise RuntimeError(
            "Cannot downgrade: repeat event bookings exist. "
            "Resolve duplicate bookings before downgrading."
        )

    with op.batch_alter_table("event_registrations") as batch_op:
        batch_op.drop_constraint(
            "uq_event_registration_booking_reference",
            type_="unique"
        )
        batch_op.create_unique_constraint(
            "uq_event_member_registration",
            ["event_id", "member_id"]
        )
        batch_op.drop_column("tickets_email_sent_at")
        batch_op.drop_column("total_amount")
        batch_op.drop_column("ticket_quantity")
        batch_op.drop_column("booking_reference")

    op.drop_table("event_tickets")
