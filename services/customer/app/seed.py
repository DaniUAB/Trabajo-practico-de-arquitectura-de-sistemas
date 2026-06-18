"""Seed vacío - sin datos de ejemplo para clientes."""
import logging

logger = logging.getLogger(__name__)


async def seed_clientes() -> None:
    """Seed sin datos de ejemplo - solo para compatibilidad"""
    logger.info("✅ Seed de customer: sin datos de ejemplo")


# Función de respaldo para compatibilidad (si se importa como seed_data)
async def seed_data() -> None:
    """Alias para seed_clientes"""
    await seed_clientes()