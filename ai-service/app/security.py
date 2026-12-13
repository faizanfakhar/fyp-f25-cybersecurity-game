"""Internal authentication for calls made by the Express API."""

from typing import Annotated

from fastapi import Header, HTTPException, status

from .config import settings


async def require_internal_key(
    x_internal_key: Annotated[str | None, Header()] = None,
) -> None:
    """Require the shared internal key when one is configured.

    The AI service is never exposed publicly, but the key gives the Express
    API a second line of defence if a port is accidentally published.
    """

    if not settings.internal_api_key:
        return

    if x_internal_key != settings.internal_api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal API key.",
        )
