"""Add website videos

Revision ID: 7a91c2d4e6f8
Revises: 5623b60bc121
"""

from alembic import op
import sqlalchemy as sa


revision = "7a91c2d4e6f8"
down_revision = "5623b60bc121"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "website_videos",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column(
            "category",
            sa.String(length=50),
            nullable=False,
            server_default="Community"
        ),
        sa.Column("source_type", sa.String(length=20), nullable=False),
        sa.Column("video_url", sa.String(length=1000), nullable=False),
        sa.Column("youtube_id", sa.String(length=50), nullable=True),
        sa.Column(
            "cloudinary_public_id",
            sa.String(length=255),
            nullable=True
        ),
        sa.Column(
            "original_filename",
            sa.String(length=255),
            nullable=True
        ),
        sa.Column("thumbnail_url", sa.String(length=1000), nullable=True),
        sa.Column(
            "thumbnail_public_id",
            sa.String(length=255),
            nullable=True
        ),
        sa.Column(
            "is_featured",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false()
        ),
        sa.Column(
            "is_published",
            sa.Boolean(),
            nullable=False,
            server_default=sa.true()
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False
        )
    )


def downgrade():
    op.drop_table("website_videos")
