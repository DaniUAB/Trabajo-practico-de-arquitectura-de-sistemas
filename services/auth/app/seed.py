import logging
import uuid

import bcrypt as _bcrypt
from sqlalchemy import select

from app.database import AsyncSessionLocal
from app.models import Rol, Usuario

logger = logging.getLogger("auth.seed")


async def seed_admin() -> None:
    async with AsyncSessionLocal() as session:
        # ── Admin ─────────────────────────────────────────────────────────────
        existe = (await session.execute(
            select(Usuario).where(Usuario.username == "admin")
        )).scalar_one_or_none()

        if existe is None:
            session.add(Usuario(
                username="admin",
                email="admin@abuelaserafina.com",
                password_hash=_bcrypt.hashpw(b"admin123", _bcrypt.gensalt()).decode(),
                rol=Rol.administrador,
                sucursal_id=None,
            ))
            logger.info("Usuario admin creado — credenciales: admin / admin123")

        # ── Vendedores (comentados) ──────────────────────────────────────────
        # Si necesitas vendedores en el futuro, descomenta esta sección
        # for v in VENDEDORES_SEED:
        #     existe_v = (await session.execute(
        #         select(Usuario).where(Usuario.username == v["username"])
        #     )).scalar_one_or_none()
        #
        #     if existe_v is None:
        #         session.add(Usuario(
        #             username=v["username"],
        #             email=v["email"],
        #             password_hash=_bcrypt.hashpw(b"vendedor123", _bcrypt.gensalt()).decode(),
        #             rol=Rol.vendedor,
        #             sucursal_id=uuid.UUID(v["sucursal_id"]),
        #         ))
        #         logger.info("Vendedor creado: %s → sucursal %s", v["username"], v["sucursal_id"])

        await session.commit()