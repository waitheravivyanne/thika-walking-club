
import hashlib
import hmac
from datetime import datetime, timedelta, time
from zoneinfo import ZoneInfo

from flask import Blueprint, jsonify, request, current_app
from sqlalchemy import func, distinct
from sqlalchemy.exc import SQLAlchemyError

from extensions import db
from models import SiteVisit
from auth_utils import admin_required


analytics_bp = Blueprint("analytics", __name__)

KENYA_TZ = ZoneInfo("Africa/Nairobi")


@analytics_bp.route("/visit", methods=["POST"])
def record_visit():
    data = request.get_json(silent=True) or {}

    visitor_id = (data.get("visitor_id") or "").strip()
    page_path = (data.get("page_path") or "").strip()

    if not visitor_id or len(visitor_id) > 100:
        return jsonify({
            "status": "error",
            "message": "Invalid visitor identifier."
        }), 400

    if not page_path or not page_path.startswith("/"):
        return jsonify({
            "status": "error",
            "message": "Invalid page path."
        }), 400

    if len(page_path) > 255 or "?" in page_path or "#" in page_path:
        return jsonify({
            "status": "error",
            "message": "Invalid page path."
        }), 400

    # Do not count administrator pages.
    if page_path.lower().startswith("/admin"):
        return jsonify({
            "status": "ignored",
            "message": "Administrator pages are excluded."
        }), 200

    secret = current_app.config.get("SECRET_KEY")

    if not secret:
        return jsonify({
            "status": "error",
            "message": "Analytics configuration unavailable."
        }), 500

    visitor_hash = hmac.new(
        secret.encode("utf-8"),
        visitor_id.encode("utf-8"),
        hashlib.sha256
    ).hexdigest()

    try:
        visit = SiteVisit(
            visitor_hash=visitor_hash,
            page_path=page_path,
            visited_at=datetime.now(KENYA_TZ)
        )

        db.session.add(visit)
        db.session.commit()

        return jsonify({
            "status": "success",
            "message": "Visit recorded."
        }), 201

    except SQLAlchemyError:
        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": "Unable to record visit."
        }), 500


@analytics_bp.route("/admin", methods=["GET"])
@admin_required()
def get_analytics():
    now = datetime.now(KENYA_TZ)
    today = now.date()

    today_start = datetime.combine(
        today,
        time.min,
        tzinfo=KENYA_TZ
    )

    seven_days_ago = today_start - timedelta(days=6)
    thirty_days_ago = today_start - timedelta(days=29)

    # Convert timestamps to Kenya local dates before grouping.
    kenya_visit_date = func.date(
        func.timezone("Africa/Nairobi", SiteVisit.visited_at)
    )

    try:
        total_views = SiteVisit.query.count()

        today_views = SiteVisit.query.filter(
            SiteVisit.visited_at >= today_start
        ).count()

        last_7_days = SiteVisit.query.filter(
            SiteVisit.visited_at >= seven_days_ago
        ).count()

        last_30_days = SiteVisit.query.filter(
            SiteVisit.visited_at >= thirty_days_ago
        ).count()

        unique_visitors = db.session.query(
            func.count(distinct(SiteVisit.visitor_hash))
        ).filter(
            SiteVisit.visited_at >= thirty_days_ago
        ).scalar() or 0

        daily_rows = db.session.query(
            kenya_visit_date,
            func.count(SiteVisit.id),
            func.count(distinct(SiteVisit.visitor_hash))
        ).filter(
            SiteVisit.visited_at >= thirty_days_ago
        ).group_by(
            kenya_visit_date
        ).all()

        daily_lookup = {
            str(day): {
                "page_views": views,
                "unique_visitors": visitors
            }
            for day, views, visitors in daily_rows
        }

        daily_visits = []

        for offset in range(30):
            day = thirty_days_ago.date() + timedelta(days=offset)

            values = daily_lookup.get(str(day), {
                "page_views": 0,
                "unique_visitors": 0
            })

            daily_visits.append({
                "date": str(day),
                **values
            })

        popular_pages = db.session.query(
            SiteVisit.page_path,
            func.count(SiteVisit.id).label("views")
        ).filter(
            SiteVisit.visited_at >= thirty_days_ago
        ).group_by(
            SiteVisit.page_path
        ).order_by(
            func.count(SiteVisit.id).desc()
        ).limit(10).all()

        return jsonify({
            "status": "success",
            "timezone": "Africa/Nairobi",
            "summary": {
                "total_page_views": total_views,
                "today_visits": today_views,
                "last_7_days": last_7_days,
                "last_30_days": last_30_days,
                "unique_visitors_30_days": unique_visitors
            },
            "daily_visits": daily_visits,
            "popular_pages": [
                {
                    "page": page,
                    "views": views
                }
                for page, views in popular_pages
            ]
        }), 200

    except SQLAlchemyError:
        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": "Unable to load website analytics."
        }), 500
