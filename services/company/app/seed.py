# services/company/app/seed.py
import logging

logger = logging.getLogger("company.seed")


async def seed_companies() -> None:
    """Seed sin datos de ejemplo"""
    logger.info("✅ Seed de company: sin datos de ejemplo")


async def seed_data() -> None:
    """Alias para seed_companies (compatibilidad)"""
    await seed_companies()