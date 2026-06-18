# services/inventory/app/seed.py
import logging

logger = logging.getLogger("inventory.seed")


async def seed_data() -> None:
    """Seed sin datos de ejemplo"""
    logger.info("✅ Seed de inventory: sin datos de ejemplo")