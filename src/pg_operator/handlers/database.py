"""kopf handlers for the namespaced PostgresDB resource."""

from __future__ import annotations

from typing import Any

import kopf

from ..config import get_settings
from ..constants import API_GROUP, API_VERSION, KIND_DATABASE, PLURAL_DATABASE
from ..k8s.resources import get_database
from ..reconcile.context import context
from ..reconcile.database import build_status, reconcile_database, teardown_database
from .common import is_paused, publish_paused, run_reconcile, run_teardown

_settings = get_settings()


async def _reconcile(body: kopf.Body, logger: Any) -> str:
    if is_paused(body):
        return await publish_paused(KIND_DATABASE, PLURAL_DATABASE, body, logger)
    ctx = context()
    announce: list[str] = []

    async def _do() -> tuple[str, dict[str, Any]]:
        obj = dict(body)
        meta = obj.get("metadata") or {}
        generation = int(meta.get("generation") or 0)
        # Status as it is stored now, read under the per-resource lock. The
        # body is whatever kopf held when this handler was queued: a pass that
        # waited on the lock behind another would otherwise decide adoption
        # from before that pass recorded anything, and mistake the database it
        # just created for one that was already there.
        stored = await get_database(ctx.k8s, str(meta.get("namespace")), str(meta.get("name")))
        previous = obj["status"] = stored.get("status") or {}
        result, instance = await reconcile_database(ctx, obj)
        status = build_status(result, instance, previous, generation)
        if result.adopted and not (
            previous.get("adopted") and previous.get("databaseName") == result.database
        ):
            announce.append(result.database)
        return result.message, status

    message = await run_reconcile(
        kind=KIND_DATABASE,
        plural=PLURAL_DATABASE,
        body=body,
        logger=logger,
        reconcile=_do,
    )
    for database in announce:
        # Once, after the first pass that succeeds and has its status stored:
        # the decision itself may have been recorded by an earlier pass that
        # failed, and a status write that fails is retried without announcing
        # the adoption a second time.
        kopf.event(
            body,
            type="Normal",
            reason="Adopted",
            message=(
                f"database {database} already existed and was adopted: "
                "its owner, PUBLIC's privileges and existing settings are left "
                "as they are, and it is never dropped"
            ),
        )
    return message


@kopf.on.create(API_GROUP, API_VERSION, PLURAL_DATABASE)
@kopf.on.update(API_GROUP, API_VERSION, PLURAL_DATABASE)
@kopf.on.resume(API_GROUP, API_VERSION, PLURAL_DATABASE)
async def reconcile(body: kopf.Body, logger: Any, **_: object) -> str:
    """Full convergence pass.

    The same code path handles creation and every later change, so adding a
    schema or an extension to an existing PostgresDB is applied here — including
    the grants and default privileges that make it usable by existing users.
    """
    return await _reconcile(body, logger)


@kopf.timer(
    API_GROUP,
    API_VERSION,
    PLURAL_DATABASE,
    interval=_settings.reconcile_interval,
    idle=_settings.reconcile_idle,
    timeout=_settings.reconcile_timeout,
    sharp=True,
)
async def reconcile_periodically(body: kopf.Body, logger: Any, **_: object) -> str:
    """Correct drift applied directly to the database, outside the operator."""
    return await _reconcile(body, logger)


@kopf.on.delete(API_GROUP, API_VERSION, PLURAL_DATABASE)
async def teardown(body: kopf.Body, logger: Any, **_: object) -> str:
    """Apply the retention policy: RETAIN keeps the database, DROP removes it."""
    ctx = context()

    async def _do() -> str:
        return await teardown_database(ctx, dict(body))

    return await run_teardown(kind=KIND_DATABASE, body=body, logger=logger, teardown=_do)
