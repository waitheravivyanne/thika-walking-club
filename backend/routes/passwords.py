import hashlib
import html
import os
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from sqlalchemy.exc import SQLAlchemyError
from werkzeug.security import check_password_hash, generate_password_hash

from extensions import db
from models import Member, PasswordResetToken
from email_service import send_email


passwords_bp = Blueprint("passwords", __name__)

RESET_TOKEN_MINUTES = 30
MIN_PASSWORD_LENGTH = 12
MAX_PASSWORD_LENGTH = 128


def utc_now():
    return datetime.now(timezone.utc)


def hash_token(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def get_expiry_utc(value):
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def valid_new_password(password, confirmation):
    if not isinstance(password, str) or not isinstance(confirmation, str):
        return "Please enter and confirm your new password."

    if len(password) < MIN_PASSWORD_LENGTH:
        return "Your password must contain at least 12 characters."

    if len(password) > MAX_PASSWORD_LENGTH:
        return "Your password cannot exceed 128 characters."

    if password != confirmation:
        return "The passwords do not match."

    return None


def frontend_base_url():
    configured_urls = os.getenv("FRONTEND_URL", "")
    urls = [item.strip().rstrip("/") for item in configured_urls.split(",") if item.strip()]
    return urls[0] if urls else None


@passwords_bp.route("/forgot-password", methods=["POST"])
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()

    if not email or len(email) > 120:
        return jsonify({
            "status": "success",
            "message": "If an account exists for that email address, a password reset link has been sent."
        }), 200

    member = Member.query.filter_by(email=email, is_active=True).first()

    # Always return the same response to avoid revealing registered emails.
    generic_response = {
        "status": "success",
        "message": "If an account exists for that email address, a password reset link has been sent."
    }

    if not member:
        return jsonify(generic_response), 200

    base_url = frontend_base_url()
    if not base_url:
        # Do not expose configuration details to the requester.
        return jsonify(generic_response), 200

    now = utc_now()
    raw_token = secrets.token_urlsafe(32)

    try:
        # Make any older unused reset links invalid.
        PasswordResetToken.query.filter_by(
            member_id=member.id,
            used_at=None
        ).update({"used_at": now}, synchronize_session=False)

        reset_record = PasswordResetToken(
            member_id=member.id,
            token_hash=hash_token(raw_token),
            expires_at=now + timedelta(minutes=RESET_TOKEN_MINUTES)
        )

        db.session.add(reset_record)
        db.session.commit()

    except SQLAlchemyError:
        db.session.rollback()
        return jsonify(generic_response), 200

    reset_url = (
        f"{base_url}/reset-password?"
        f"{urlencode({'token': raw_token})}"
    )

    safe_name = html.escape(member.full_name or "TWC Member")
    safe_url = html.escape(reset_url, quote=True)

    email_html = f"""
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#101510;line-height:1.6">
      <h2 style="color:#005C24">Thika Walking Club</h2>
      <p>Hello {safe_name},</p>
      <p>We received a request to reset the password for your TWC account.</p>
      <p>
        <a href="{safe_url}"
           style="display:inline-block;background:#008C32;color:#ffffff;padding:13px 22px;text-decoration:none;border-radius:6px;font-weight:bold">
          RESET MY PASSWORD
        </a>
      </p>
      <p>This link expires in 30 minutes and can only be used once.</p>
      <p>If you did not request this, you can ignore this email.</p>
      <p>Thika Walking Club</p>
    </div>
    """

    try:
        sent = send_email(
            member.email,
            "Thika Walking Club - Password Reset",
            email_html
        )

        if not sent:
            print("Password reset email could not be submitted to Resend.")

            # Invalidate the unused token if email submission failed.
            reset_record.used_at = utc_now()
            db.session.commit()

    except Exception as error:
        db.session.rollback()
        print(f"Password reset email error: {error}")

        # Do not reveal account existence or email delivery details.
        try:
            reset_record.used_at = utc_now()
            db.session.commit()
        except SQLAlchemyError:
            db.session.rollback()

    return jsonify(generic_response), 200


@passwords_bp.route("/reset-password", methods=["POST"])
def reset_password():
    data = request.get_json(silent=True) or {}

    token = (data.get("token") or "").strip()
    password = data.get("password")
    confirm_password = data.get("confirm_password")

    if not token:
        return jsonify({
            "status": "error",
            "message": "The password reset link is invalid or has expired."
        }), 400

    validation_error = valid_new_password(password, confirm_password)
    if validation_error:
        return jsonify({
            "status": "error",
            "message": validation_error
        }), 400

    reset_record = PasswordResetToken.query.filter_by(
        token_hash=hash_token(token),
        used_at=None
    ).first()

    if not reset_record:
        return jsonify({
            "status": "error",
            "message": "The password reset link is invalid, expired or already used."
        }), 400

    if get_expiry_utc(reset_record.expires_at) <= utc_now():
        return jsonify({
            "status": "error",
            "message": "This password reset link has expired. Please request another one."
        }), 400

    member = db.session.get(Member, reset_record.member_id)

    if not member or not member.is_active:
        return jsonify({
            "status": "error",
            "message": "This password reset link is invalid or has expired."
        }), 400

    now = utc_now()

    try:
        member.password_hash = generate_password_hash(password)
        reset_record.used_at = now

        # Invalidate every other outstanding reset link for this account.
        PasswordResetToken.query.filter(
            PasswordResetToken.member_id == member.id,
            PasswordResetToken.id != reset_record.id,
            PasswordResetToken.used_at.is_(None)
        ).update({"used_at": now}, synchronize_session=False)

        db.session.commit()

        return jsonify({
            "status": "success",
            "message": "Your password has been reset successfully. You can now log in."
        }), 200

    except SQLAlchemyError:
        db.session.rollback()
        return jsonify({
            "status": "error",
            "message": "Unable to reset your password. Please try again."
        }), 500


@passwords_bp.route("/change-password", methods=["POST"])
@jwt_required()
def change_password():
    member_id = get_jwt_identity()
    member = db.session.get(Member, member_id)

    if not member or not member.is_active:
        return jsonify({
            "status": "error",
            "message": "Your account could not be found."
        }), 404

    data = request.get_json(silent=True) or {}

    current_password = data.get("current_password") or ""
    new_password = data.get("new_password")
    confirm_password = data.get("confirm_password")

    if not current_password:
        return jsonify({
            "status": "error",
            "message": "Please enter your current password."
        }), 400

    if not check_password_hash(member.password_hash, current_password):
        return jsonify({
            "status": "error",
            "message": "Your current password is incorrect."
        }), 400

    validation_error = valid_new_password(new_password, confirm_password)
    if validation_error:
        return jsonify({
            "status": "error",
            "message": validation_error
        }), 400

    if check_password_hash(member.password_hash, new_password):
        return jsonify({
            "status": "error",
            "message": "Your new password must be different from your current password."
        }), 400

    now = utc_now()

    try:
        member.password_hash = generate_password_hash(new_password)

        PasswordResetToken.query.filter(
            PasswordResetToken.member_id == member.id,
            PasswordResetToken.used_at.is_(None)
        ).update({"used_at": now}, synchronize_session=False)

        db.session.commit()

        return jsonify({
            "status": "success",
            "message": "Your password has been changed successfully."
        }), 200

    except SQLAlchemyError:
        db.session.rollback()
        return jsonify({
            "status": "error",
            "message": "Unable to change your password. Please try again."
        }), 500
