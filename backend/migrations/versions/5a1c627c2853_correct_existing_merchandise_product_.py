"""Correct existing merchandise product types and variants.

Revision ID: 5a1c627c2853
Revises: 4b8f2c91d6a3
"""

from alembic import op


revision = "5a1c627c2853"
down_revision = "4b8f2c91d6a3"
branch_labels = None
depends_on = None


def upgrade():
    # Correct product types using product names, not database IDs.
    op.execute("""
        UPDATE merchandise_products
        SET product_type = CASE
            WHEN UPPER(name) LIKE '%HAT%' THEN 'hat'
            WHEN UPPER(name) LIKE '%T-SHIRT%'
              OR UPPER(name) LIKE '%T SHIRT%' THEN 'tshirt'
            WHEN UPPER(name) LIKE '%CROPPED%HOODIE%' THEN 'cropped_hoodie'
            WHEN UPPER(name) LIKE '%HOODIE%' THEN 'hoodie'
            WHEN UPPER(name) LIKE '%VEST%TOP%' THEN 'vest_top'
            WHEN UPPER(name) LIKE '%CROP%TOP%'
              OR UPPER(name) LIKE '%COP%TOP%' THEN 'crop_top'
            WHEN UPPER(name) LIKE '%SHORT%' THEN 'shorts'
            ELSE product_type
        END
    """)

    # Add missing clothing variants: XS-XXL, Black and White.
    op.execute("""
        INSERT INTO merchandise_variants
            (product_id, size, colour, stock_quantity)
        SELECT p.id, s.size, c.colour, 100
        FROM merchandise_products p
        CROSS JOIN (
            VALUES ('XS'), ('S'), ('M'), ('L'), ('XL'), ('XXL')
        ) AS s(size)
        CROSS JOIN (
            VALUES ('Black'), ('White')
        ) AS c(colour)
        WHERE p.product_type IN (
            'tshirt', 'hoodie', 'cropped_hoodie',
            'vest_top', 'crop_top'
        )
        AND NOT EXISTS (
            SELECT 1
            FROM merchandise_variants v
            WHERE v.product_id = p.id
              AND v.size = s.size
              AND v.colour = c.colour
        )
    """)

    # Add missing Green variants for shorts.
    op.execute("""
        INSERT INTO merchandise_variants
            (product_id, size, colour, stock_quantity)
        SELECT p.id, s.size, 'Green', 100
        FROM merchandise_products p
        CROSS JOIN (
            VALUES ('XS'), ('S'), ('M'), ('L'), ('XL'), ('XXL')
        ) AS s(size)
        WHERE p.product_type = 'shorts'
        AND NOT EXISTS (
            SELECT 1
            FROM merchandise_variants v
            WHERE v.product_id = p.id
              AND v.size = s.size
              AND v.colour = 'Green'
        )
    """)

    # Add missing ONE SIZE hat variants.
    op.execute("""
        INSERT INTO merchandise_variants
            (product_id, size, colour, stock_quantity)
        SELECT p.id, 'ONE SIZE', c.colour, 100
        FROM merchandise_products p
        CROSS JOIN (
            VALUES ('Black'), ('White')
        ) AS c(colour)
        WHERE p.product_type = 'hat'
        AND NOT EXISTS (
            SELECT 1
            FROM merchandise_variants v
            WHERE v.product_id = p.id
              AND v.size = 'ONE SIZE'
              AND v.colour = c.colour
        )
    """)


def downgrade():
    # Preserve variants and product types to protect existing orders.
    pass
