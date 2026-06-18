# services/sales/app/seed.py
import logging

logger = logging.getLogger("sales.seed")


async def seed_data() -> None:
    """Seed sin datos de ejemplo"""
    logger.info("✅ Seed de sales: sin datos de ejemplo")