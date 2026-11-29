"""Redesign merchandise stock options.

Revision ID: 4b8f2c91d6a3
Revises: 7ed2f84d4e19
"""

from alembic import op
import sqlalchemy as sa


revision = "4b8f2c91d6a3"
down_revision = "7ed2f84d4e19"
branch_labels = None
depends_on = None


def upgrade():
    # Add product type. Existing products temporarily receive tshirt.
    op.add_column(
        "merchandise_products",
        sa.Column(
            "product_type",
            sa.String(length=30),
            nullable=False,
            server_default="tshirt"
        )
    )

    # Assign the correct types to the existing products.
    op.execute("""
        UPDATE merchandise_products
        SET product_type = CASE id
            WHEN 1 THEN 'tshirt'
            WHEN 2 THEN 'hoodie'
            WHEN 3 THEN 'cropped_hoodie'
            WHEN 4 THEN 'vest_top'
            WHEN 5 THEN 'crop_top'
            WHEN 6 THEN 'shorts'
            WHEN 7 THEN 'hat'
            ELSE product_type
        END
    """)

    # Remove the temporary database default.
    op.alter_column(
        "merchandise_products",
        "product_type",
        server_default=None
    )

    # Reset every existing variant to the agreed starting quantity.
    op.execute("""
        UPDATE merchandise_variants
        SET stock_quantity = 100
    """)

    # Add Green shorts variants where they do not already exist.
    op.execute("""
        INSERT INTO merchandise_variants
            (product_id, size, colour, stock_quantity)
        SELECT
            6, sizes.size, 'Green', 100
        FROM (
            VALUES ('XS'), ('S'), ('M'), ('L'), ('XL'), ('XXL')
        ) AS sizes(size)
        WHERE EXISTS (
            SELECT 1
            FROM merchandise_products
            WHERE id = 6 AND product_type = 'shorts'
        )
        AND NOT EXISTS (
            SELECT 1
            FROM merchandise_variants existing
            WHERE existing.product_id = 6
              AND existing.size = sizes.size
              AND existing.colour = 'Green'
        )
    """)

    # Add one-size hats in Black and White.
    op.execute("""
        INSERT INTO merchandise_variants
            (product_id, size, colour, stock_quantity)
        SELECT
            7, 'ONE SIZE', colours.colour, 100
        FROM (
            VALUES ('Black'), ('White')
        ) AS colours(colour)
        WHERE EXISTS (
            SELECT 1
            FROM merchandise_products
            WHERE id = 7 AND product_type = 'hat'
        )
        AND NOT EXISTS (
            SELECT 1
            FROM merchandise_variants existing
            WHERE existing.product_id = 7
              AND existing.size = 'ONE SIZE'
              AND existing.colour = colours.colour
        )
    """)


def downgrade():
    # Keep variants and stock records to avoid breaking any orders
    # that may have been placed after this migration.
    # Stock resets cannot be reversed because the previous quantities
    # are not stored in the migration.
    op.drop_column("merchandise_products", "product_type")
