import os
import re
from urllib.parse import urlparse, parse_qs

from flask import Blueprint, jsonify, request, current_app
from sqlalchemy.exc import SQLAlchemyError
from werkzeug.utils import secure_filename

from extensions import db
from models import WebsiteVideo
from auth_utils import admin_required

from cloudinary_storage import (
    upload_video,
    delete_video,
    upload_image,
    delete_image
)


videos_bp = Blueprint("videos", __name__)

VIDEO_FOLDER = "thika-walking-club/videos"
THUMBNAIL_FOLDER = "thika-walking-club/video-thumbnails"

MAX_VIDEO_SIZE = 100 * 1024 * 1024
MAX_THUMBNAIL_SIZE = 8 * 1024 * 1024

ALLOWED_VIDEO_EXTENSIONS = {"mp4", "webm", "mov"}
ALLOWED_THUMBNAIL_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}

ALLOWED_CATEGORIES = {
    "Walks",
    "Events",
    "Workouts",
    "Community"
}


def error_response(message, status=400):
    return jsonify({
        "status": "error",
        "message": message
    }), status


def parse_boolean(value, default=False):
    if value is None:
        return default

    if isinstance(value, bool):
        return value

    return str(value).strip().lower() in {
        "true", "1", "yes", "on"
    }


def validate_youtube_url(value):
    if not isinstance(value, str):
        return None

    value = value.strip()

    try:
        parsed = urlparse(value)
    except ValueError:
        return None

    host = (parsed.hostname or "").lower()

    if host in {"youtube.com", "www.youtube.com", "m.youtube.com"}:
        if parsed.path == "/watch":
            video_id = parse_qs(parsed.query).get("v", [None])[0]
        elif parsed.path.startswith("/embed/"):
            video_id = parsed.path.split("/embed/", 1)[1].split("/")[0]
        elif parsed.path.startswith("/shorts/"):
            video_id = parsed.path.split("/shorts/", 1)[1].split("/")[0]
        else:
            video_id = None

    elif host == "youtu.be":
        video_id = parsed.path.strip("/").split("/")[0]
    else:
        return None

    if not video_id or not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id):
        return None

    return video_id


def validate_video_file(file):
    if not file or not file.filename:
        return None, "Please select a video file."

    filename = secure_filename(file.filename)

    if not filename or "." not in filename:
        return None, "Please select a valid video file."

    extension = filename.rsplit(".", 1)[1].lower()

    if extension not in ALLOWED_VIDEO_EXTENSIONS:
        return None, "Only MP4, WEBM and MOV videos are allowed."

    file.seek(0, os.SEEK_END)
    size = file.tell()
    file.seek(0)

    if size <= 0:
        return None, "The selected video is empty."

    if size > MAX_VIDEO_SIZE:
        return None, "The video must not exceed 100 MB."

    return filename, None


def validate_thumbnail_file(file):
    if not file or not file.filename:
        return None, None

    filename = secure_filename(file.filename)

    if not filename or "." not in filename:
        return None, "Please select a valid thumbnail image."

    extension = filename.rsplit(".", 1)[1].lower()

    if extension not in ALLOWED_THUMBNAIL_EXTENSIONS:
        return None, "Thumbnail must be JPG, PNG or WEBP."

    file.seek(0, os.SEEK_END)
    size = file.tell()
    file.seek(0)

    if size <= 0:
        return None, "The thumbnail image is empty."

    if size > MAX_THUMBNAIL_SIZE:
        return None, "The thumbnail must not exceed 8 MB."

    return filename, None


def serialize_video(video):
    return {
        "id": video.id,
        "title": video.title,
        "description": video.description,
        "category": video.category,
        "source_type": video.source_type,
        "video_url": video.video_url,
        "youtube_id": video.youtube_id,
        "thumbnail_url": video.thumbnail_url,
        "is_featured": bool(video.is_featured),
        "is_published": bool(video.is_published),
        "original_filename": video.original_filename,
        "created_at": (
            video.created_at.isoformat()
            if video.created_at else None
        ),
        "updated_at": (
            video.updated_at.isoformat()
            if video.updated_at else None
        )
    }


def upload_thumbnail(file):
    if not file or not file.filename:
        return None

    result = upload_image(
        file,
        folder=THUMBNAIL_FOLDER
    )

    return {
        "url": result["secure_url"],
        "public_id": result["public_id"]
    }


def remove_video_assets(video):
    try:
        if video.cloudinary_public_id:
            delete_video(video.cloudinary_public_id)

        if video.thumbnail_public_id:
            delete_image(video.thumbnail_public_id)

    except Exception:
        current_app.logger.exception(
            "Unable to remove one or more video assets."
        )


# PUBLIC: Published videos only.
@videos_bp.route("/", methods=["GET"])
def get_public_videos():
    query = WebsiteVideo.query.filter_by(
        is_published=True
    )

    if request.args.get("featured", "").lower() == "true":
        query = query.filter_by(is_featured=True)

    category = request.args.get("category")

    if category:
        if category not in ALLOWED_CATEGORIES:
            return error_response("Invalid video category.")

        query = query.filter_by(category=category)

    videos = query.order_by(
        WebsiteVideo.created_at.desc()
    ).all()

    return jsonify({
        "status": "success",
        "videos": [serialize_video(video) for video in videos],
        "total": len(videos)
    }), 200


# ADMIN: All videos, including unpublished ones.
@videos_bp.route("/admin", methods=["GET"])
@admin_required()
def get_admin_videos():
    videos = WebsiteVideo.query.order_by(
        WebsiteVideo.created_at.desc()
    ).all()

    return jsonify({
        "status": "success",
        "videos": [serialize_video(video) for video in videos],
        "total": len(videos)
    }), 200


# ADMIN: Create a YouTube video or upload a video file.
@videos_bp.route("/", methods=["POST"])
@admin_required()
def create_video():
    data = request.form

    title = data.get("title", "").strip()
    description = data.get("description", "").strip()
    category = data.get("category", "Community").strip()

    if not title or len(title) > 200:
        return error_response(
            "Enter a video title of no more than 200 characters."
        )

    if len(description) > 5000:
        return error_response(
            "The description must not exceed 5,000 characters."
        )

    if category not in ALLOWED_CATEGORIES:
        return error_response("Select a valid video category.")

    video_file = request.files.get("video_file")
    youtube_url = data.get("youtube_url", "").strip()

    if bool(video_file and video_file.filename) == bool(youtube_url):
        return error_response(
            "Provide either a YouTube link or a video upload, not both."
        )

    uploaded_video = None
    uploaded_thumbnail = None

    try:
        if youtube_url:
            youtube_id = validate_youtube_url(youtube_url)

            if not youtube_id:
                return error_response(
                    "Enter a valid YouTube video link."
                )

            source_type = "youtube"
            video_url = youtube_url
            cloudinary_public_id = None
            original_filename = None

            thumbnail_url = (
                f"https://img.youtube.com/vi/{youtube_id}/hqdefault.jpg"
            )
            thumbnail_public_id = None

        else:
            filename, validation_error = validate_video_file(video_file)

            if validation_error:
                return error_response(validation_error)

            uploaded_video = upload_video(
                video_file,
                folder=VIDEO_FOLDER
            )

            source_type = "upload"
            video_url = uploaded_video["secure_url"]
            cloudinary_public_id = uploaded_video["public_id"]
            original_filename = filename
            youtube_id = None
            thumbnail_url = None
            thumbnail_public_id = None

        thumbnail_file = request.files.get("thumbnail_file")

        if thumbnail_file and thumbnail_file.filename:
            _, validation_error = validate_thumbnail_file(thumbnail_file)

            if validation_error:
                if uploaded_video:
                    delete_video(uploaded_video["public_id"])
                return error_response(validation_error)

            uploaded_thumbnail = upload_thumbnail(thumbnail_file)

            thumbnail_url = uploaded_thumbnail["url"]
            thumbnail_public_id = uploaded_thumbnail["public_id"]

        video = WebsiteVideo(
            title=title,
            description=description or None,
            category=category,
            source_type=source_type,
            video_url=video_url,
            youtube_id=youtube_id,
            cloudinary_public_id=cloudinary_public_id,
            original_filename=original_filename,
            thumbnail_url=thumbnail_url,
            thumbnail_public_id=thumbnail_public_id,
            is_featured=parse_boolean(
                data.get("is_featured"), False
            ),
            is_published=parse_boolean(
                data.get("is_published"), True
            )
        )

        db.session.add(video)
        db.session.commit()

        return jsonify({
            "status": "success",
            "message": "Video added successfully.",
            "video": serialize_video(video)
        }), 201

    except SQLAlchemyError:
        db.session.rollback()

        if uploaded_video:
            delete_video(uploaded_video["public_id"])

        if uploaded_thumbnail:
            delete_image(uploaded_thumbnail["public_id"])

        current_app.logger.exception("Database error creating video.")

        return error_response(
            "Unable to save the video. Please try again.",
            500
        )

    except Exception:
        db.session.rollback()

        if uploaded_video:
            delete_video(uploaded_video["public_id"])

        if uploaded_thumbnail:
            delete_image(uploaded_thumbnail["public_id"])

        current_app.logger.exception("Video creation failed.")

        return error_response(
            "Unable to upload or save the video. Please try again.",
            500
        )


# ADMIN: Edit video details and publishing options.
@videos_bp.route("/<int:video_id>", methods=["PUT"])
@admin_required()
def update_video(video_id):
    video = db.session.get(WebsiteVideo, video_id)

    if not video:
        return error_response("Video not found.", 404)

    data = (
        request.form
        if request.form
        else (request.get_json(silent=True) or {})
    )

    title = data.get("title", video.title)

    if not isinstance(title, str) or not title.strip() or len(title.strip()) > 200:
        return error_response("Enter a valid video title.")

    description = data.get("description", video.description or "")
    category = data.get("category", video.category)

    if not isinstance(description, str) or len(description) > 5000:
        return error_response("Description must not exceed 5,000 characters.")

    if category not in ALLOWED_CATEGORIES:
        return error_response("Select a valid video category.")

    thumbnail_file = request.files.get("thumbnail_file")
    uploaded_thumbnail = None

    try:
        if thumbnail_file and thumbnail_file.filename:
            _, validation_error = validate_thumbnail_file(thumbnail_file)

            if validation_error:
                return error_response(validation_error)

            uploaded_thumbnail = upload_thumbnail(thumbnail_file)

        video.title = title.strip()
        video.description = description.strip() or None
        video.category = category

        if "is_featured" in data:
            video.is_featured = parse_boolean(data.get("is_featured"))

        if "is_published" in data:
            video.is_published = parse_boolean(data.get("is_published"))

        old_thumbnail_id = video.thumbnail_public_id

        if uploaded_thumbnail:
            video.thumbnail_url = uploaded_thumbnail["url"]
            video.thumbnail_public_id = uploaded_thumbnail["public_id"]

        db.session.commit()

        if uploaded_thumbnail and old_thumbnail_id:
            delete_image(old_thumbnail_id)

        return jsonify({
            "status": "success",
            "message": "Video updated successfully.",
            "video": serialize_video(video)
        }), 200

    except SQLAlchemyError:
        db.session.rollback()

        if uploaded_thumbnail:
            delete_image(uploaded_thumbnail["public_id"])

        current_app.logger.exception("Database error updating video.")

        return error_response(
            "Unable to update the video.",
            500
        )

    except Exception:
        db.session.rollback()

        if uploaded_thumbnail:
            delete_image(uploaded_thumbnail["public_id"])

        current_app.logger.exception("Video update failed.")

        return error_response(
            "Unable to update the video.",
            500
        )


# ADMIN: Delete a video and its Cloudinary assets.
@videos_bp.route("/<int:video_id>", methods=["DELETE"])
@admin_required()
def delete_video_record(video_id):
    video = db.session.get(WebsiteVideo, video_id)

    if not video:
        return error_response("Video not found.", 404)

    try:
        db.session.delete(video)
        db.session.commit()

        remove_video_assets(video)

        return jsonify({
            "status": "success",
            "message": "Video deleted successfully."
        }), 200

    except SQLAlchemyError:
        db.session.rollback()

        current_app.logger.exception("Database error deleting video.")

        return error_response(
            "Unable to delete the video.",
            500
        )