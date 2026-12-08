import asyncio
import time
import logging
from collections import deque
from typing import Dict, Deque, Tuple
from fastapi import Request, HTTPException

logger = logging.getLogger("sankalp.ratelimit")


def get_client_ip(request: Request) -> str:
    """Extract client IP safely, accounting for Vercel/reverse-proxy headers."""
    vercel_ip = request.headers.get("x-vercel-forwarded-for") or request.headers.get("x-real-ip")
    if vercel_ip:
        return vercel_ip.split(",")[0].strip()[:64]
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()[:64]
    if request.client and request.client.host:
        return str(request.client.host)[:64]
    return "unknown"


class SlidingWindowRateLimiter:
    """
    Lightweight zero-dependency sliding-window rate limiter.

    NOTE ON SERVERLESS ARCHITECTURE:
    Because Sankalp deploys as serverless functions on Vercel without a paid
    distributed store (e.g., Redis/Upstash), rate-limit counters reside in the
    warm Python process memory. Within a warm container they enforce strict
    thresholds, though separate cold-start instances maintain independent windows.
    """

    def __init__(self, max_keys: int = 10000):
        self._buckets: Dict[str, Deque[float]] = {}
        self._max_keys = max_keys
        self._lock = asyncio.Lock()

    async def check(self, bucket_key: str, limit: int, window_seconds: int) -> Tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds

        async with self._lock:
            # Opportunistic bounded eviction when table grows large
            if len(self._buckets) > self._max_keys:
                stale = [k for k, dq in self._buckets.items() if not dq or dq[-1] < cutoff]
                for k in stale:
                    self._buckets.pop(k, None)
                if len(self._buckets) > self._max_keys:
                    # Drop oldest arbitrary slice to cap memory
                    for k in list(self._buckets.keys())[: self._max_keys // 4]:
                        self._buckets.pop(k, None)

            dq = self._buckets.setdefault(bucket_key, deque())
            while dq and dq[0] <= cutoff:
                dq.popleft()

            if len(dq) >= limit:
                retry_after = max(1, int(dq[0] + window_seconds - now) + 1)
                return False, retry_after

            dq.append(now)
            return True, 0

    async def enforce(self, request: Request, scope: str, limit: int, window_seconds: int, subject: str = "") -> None:
        ip = get_client_ip(request)
        key = f"{scope}:{ip}:{subject}" if subject else f"{scope}:{ip}"
        allowed, retry_after = await self.check(key, limit, window_seconds)
        if not allowed:
            logger.warning(f"Rate limit exceeded for scope={scope} ip={ip}")
            raise HTTPException(
                status_code=429,
                detail=f"Too many requests. Please wait {retry_after} seconds and try again.",
                headers={"Retry-After": str(retry_after)}
            )

    def reset(self) -> None:
        """Reset all in-memory buckets (intended for automated tests)."""
        self._buckets.clear()


rate_limiter = SlidingWindowRateLimiter()
