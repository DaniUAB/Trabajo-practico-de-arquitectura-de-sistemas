# services/product/app/seed.py
import logging

logger = logging.getLogger("product.seed")


async def seed_data() -> None:
    """Seed sin datos de ejemplo"""
    logger.info("✅ Seed de products: sin datos de ejemplo")