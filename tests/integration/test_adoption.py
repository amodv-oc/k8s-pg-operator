"""Adopting a database that existed before its PostgresDB.

The legacy database here is built the way an application that predates the
operator would have built it: by its own login, which owns the database, its
schema and its tables, with a second login that reads through an explicit grant
and connects through PUBLIC. Adoption must leave every one of those working,
and still give the operator's group roles access - all as the RDS-like
non-superuser managing role.
"""

from __future__ import annotations

import contextlib
import dataclasses
from typing import Any

import pytest
from psycopg import sql

from pg_operator.config import Settings
from pg_operator.constants import PLURAL_DATABASE
from pg_operator.errors import ConfigurationError
from pg_operator.postgres import database as pgdb
from pg_operator.postgres import roles as pgroles
from pg_operator.postgres.connection import Endpoint, PoolRegistry
from pg_operator.postgres.server import describe_server
from pg_operator.postgres.sql import execute, fetch_scalar
from pg_operator.reconcile.context import ReconcileContext
from pg_operator.reconcile.database import reconcile_database, teardown_database

from ..conftest import requires_postgres, superuser_execute
from . import test_reconcile_end_to_end as e2e

# The end-to-end module's fixtures and helpers: a faked cluster holding the
# instance, a reconcile context, and cleanup that drops whatever a test made.
k8s = e2e.k8s
ctx = e2e.ctx
cleanup = e2e.cleanup
db_resource = e2e.db_resource
run_db = e2e.run_db

pytestmark = [requires_postgres, pytest.mark.asyncio]

PASSWORD = "legacy-pw"


def _as(endpoint: Endpoint, role: str) -> Endpoint:
    return dataclasses.replace(endpoint, instance=f"as-{role}", username=role, password=PASSWORD)


async def _scalar(pools: PoolRegistry, endpoint: Endpoint, database: str | None, query: str, *params: Any) -> Any:
    async with pools.connection(endpoint, database) as conn:
        return await fetch_scalar(conn, sql.SQL(query), params or None)  # type: ignore[arg-type]


@dataclasses.dataclass
class Legacy:
    database: str
    app: str
    reader: str
    app_endpoint: Endpoint
    reader_endpoint: Endpoint


@pytest.fixture
async def legacy(pools, endpoint, settings: Settings, cleanup, unique):
    """A database its own application login built, before any PostgresDB."""
    databases, roles = cleanup
    name = f"adopt_{unique}"
    app, reader = f"legacy_app_{unique}", f"legacy_reader_{unique}"
    databases.append(name)
    roles.extend([f"{name}_owner", f"{name}_rw", f"{name}_ro", app, reader])

    async with pools.connection(endpoint) as conn:
        for role in (app, reader):
            await execute(
                conn,
                sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(sql.Identifier(role), sql.Literal(PASSWORD)),
            )
        await execute(conn, sql.SQL("ALTER ROLE {} CREATEDB").format(sql.Identifier(app)))

    own = PoolRegistry(settings)
    app_ep, reader_ep = _as(endpoint, app), _as(endpoint, reader)
    try:
        async with own.connection(app_ep) as conn:
            await execute(conn, sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
            await execute(conn, sql.SQL("ALTER DATABASE {} SET work_mem = '8MB'").format(sql.Identifier(name)))
        async with own.connection(app_ep, name) as conn:
            for statement in (
                "CREATE SCHEMA app",
                "CREATE TABLE app.orders (id serial PRIMARY KEY, note text)",
                "INSERT INTO app.orders (note) VALUES ('before adoption')",
                "CREATE EXTENSION pgcrypto",
            ):
                await execute(conn, sql.SQL(statement))  # type: ignore[arg-type]
            await execute(conn, sql.SQL("GRANT USAGE ON SCHEMA app TO {}").format(sql.Identifier(reader)))
            await execute(conn, sql.SQL("GRANT SELECT ON app.orders TO {}").format(sql.Identifier(reader)))
    finally:
        await own.close_all()
    async with pools.connection(endpoint) as conn:
        await execute(conn, sql.SQL("ALTER ROLE {} NOCREATEDB").format(sql.Identifier(app)))

    yield Legacy(name, app, reader, app_ep, reader_ep)

    # Dropping the database needs its owner's rights, which a test that failed
    # before the operator took them never got.
    async with pools.connection(endpoint) as conn:
        server = await describe_server(conn)
        await pgroles.ensure_self_membership(conn, app, per_grant_options=server.supports_per_grant_options)


def _resource(legacy: Legacy, **spec: Any) -> dict[str, Any]:
    return db_resource(
        legacy.database,
        schemas=[{"name": "app"}],
        extensions=[{"name": "pgcrypto"}],
        **spec,
    )


async def test_adoption_leaves_existing_users_working(ctx, k8s, legacy: Legacy, pools, endpoint, settings) -> None:
    obj = _resource(legacy)
    k8s.custom.add(obj, PLURAL_DATABASE)
    status = await run_db(ctx, obj)
    name = legacy.database

    # Reported.
    assert status["adopted"] is True
    assert status["adoptedAt"]
    assert status["databaseOwner"] == legacy.app
    assert status["adoptedSchemas"] == ["app", "public"]
    assert status["managedSchemas"] == []
    assert status["adoptedExtensions"] == ["pgcrypto"]
    assert status["managedExtensions"] == []
    assert status["retentionPolicy"] == "RETAIN"
    assert status["unmanageableOwners"] == []
    assert status["ungrantedObjects"] == {"count": 0, "sample": []}
    conditions = {c["type"]: c for c in status["conditions"]}
    assert conditions["Synced"]["status"] == "True", conditions["Synced"]["message"]
    # The decision was recorded on the resource before anything was changed.
    stored = k8s.custom.get_stored(PLURAL_DATABASE, "team-a", name)
    assert stored is not None and stored["status"]["databaseName"] == name

    # Ownership untouched.
    async with pools.connection(endpoint) as conn:
        state = await pgdb.get_database(conn, name)
        assert state is not None and state.owner == legacy.app
        assert "work_mem" in await pgdb.get_database_parameters(conn, name)
    async with pools.connection(endpoint, name) as conn:
        owners = {s.name: s.owner for s in await pgdb.list_schemas(conn)}
        assert owners["app"] == legacy.app

    # The existing logins carry on as before: the reader still connects through
    # PUBLIC and reads, and the application still owns and changes its schema.
    own = PoolRegistry(settings)
    try:
        async with own.connection(legacy.reader_endpoint, name) as conn:
            assert await fetch_scalar(conn, sql.SQL("SELECT count(*) FROM app.orders")) == 1
        async with own.connection(legacy.app_endpoint, name) as conn:
            await execute(conn, sql.SQL("ALTER TABLE app.orders ADD COLUMN placed_at timestamptz"))
            await execute(conn, sql.SQL("CREATE TABLE app.later (id int)"))
            await execute(conn, sql.SQL("CREATE SCHEMA app_extra"))
            await execute(conn, sql.SQL("DROP SCHEMA app_extra"))
    finally:
        await own.close_all()

    # And the operator's groups can use both the existing table and one the
    # application created afterwards, through default privileges on its role.
    async with pools.connection(endpoint, name) as conn:
        for table in ("app.orders", "app.later"):
            assert await fetch_scalar(
                conn, sql.SQL("SELECT has_table_privilege(%s, %s, 'SELECT')"), (f"{name}_ro", table)
            ), table
            assert await fetch_scalar(
                conn, sql.SQL("SELECT has_table_privilege(%s, %s, 'INSERT')"), (f"{name}_rw", table)
            ), table
        assert await fetch_scalar(
            conn,
            sql.SQL("SELECT has_database_privilege(%s, current_database(), 'CREATE')"),
            (f"{name}_owner",),
        )

    # Steady state: a second pass changes nothing and stays adopted.
    obj["metadata"]["generation"] = 2
    result, _ = await reconcile_database(ctx, obj)
    assert result.adopted is True
    assert result.changes == []
    assert result.ungranted.count == 0


async def test_removing_an_adopted_schema_or_setting_takes_nothing_away(ctx, k8s, legacy: Legacy, pools, endpoint) -> None:
    obj = _resource(legacy, retentionPolicy="DROP", parameters={"work_mem": "8MB", "lock_timeout": "5s"})
    k8s.custom.add(obj, PLURAL_DATABASE)
    status = await run_db(ctx, obj)
    # work_mem already had that value; only lock_timeout is the operator's.
    assert status["managedParameters"] == ["lock_timeout"]

    obj["spec"] = {"instanceRef": obj["spec"]["instanceRef"], "retentionPolicy": "DROP"}
    obj["metadata"]["generation"] = 2
    status = await run_db(ctx, obj)

    async with pools.connection(endpoint) as conn:
        parameters = await pgdb.get_database_parameters(conn, legacy.database)
    assert "work_mem" in parameters
    assert "lock_timeout" not in parameters
    assert status["managedParameters"] == []
    async with pools.connection(endpoint, legacy.database) as conn:
        assert "app" in {s.name for s in await pgdb.list_schemas(conn)}
        assert "pgcrypto" in {e.name for e in await pgdb.list_extensions(conn)}
    assert "app" in status["unmanagedSchemas"]


async def test_explicit_fields_still_apply_to_an_adopted_database(ctx, k8s, legacy: Legacy, pools, endpoint) -> None:
    obj = _resource(legacy, connectionLimit=40, revokePublicConnect=True, comment="adopted")
    k8s.custom.add(obj, PLURAL_DATABASE)
    await run_db(ctx, obj)

    async with pools.connection(endpoint) as conn:
        state = await pgdb.get_database(conn, legacy.database)
        assert state is not None
        assert state.connection_limit == 40
        assert state.owner == legacy.app
        # Asked for explicitly, so PUBLIC loses CONNECT; the reader's explicit
        # SELECT is untouched, but it now needs a group role to connect.
        assert not await fetch_scalar(
            conn,
            sql.SQL("SELECT has_database_privilege('public', %s, 'CONNECT')"),
            (legacy.database,),
        )


async def test_adopted_database_survives_a_drop_teardown(ctx, k8s, legacy: Legacy, pools, endpoint) -> None:
    obj = _resource(legacy, retentionPolicy="DROP")
    k8s.custom.add(obj, PLURAL_DATABASE)
    await run_db(ctx, obj)

    message = await teardown_database(ctx, obj)

    assert "was adopted" in message
    async with pools.connection(endpoint) as conn:
        assert await pgdb.get_database(conn, legacy.database) is not None
        for role in (f"{legacy.database}_owner", f"{legacy.database}_rw", f"{legacy.database}_ro"):
            assert await pgroles.role_exists(conn, role)


async def test_unreconciled_drop_teardown_never_drops_an_existing_database(ctx, legacy: Legacy, pools, endpoint) -> None:
    obj = _resource(legacy, retentionPolicy="DROP")  # deleted before any pass ran

    message = await teardown_database(ctx, obj)

    assert "never recorded creating it" in message
    async with pools.connection(endpoint) as conn:
        assert await pgdb.get_database(conn, legacy.database) is not None


async def test_a_login_role_with_a_group_role_name_is_refused(ctx, k8s, legacy: Legacy, pools, endpoint) -> None:
    rw = f"{legacy.database}_rw"
    async with pools.connection(endpoint) as conn:
        await execute(conn, sql.SQL("CREATE ROLE {} LOGIN").format(sql.Identifier(rw)))
    obj = _resource(legacy)
    k8s.custom.add(obj, PLURAL_DATABASE)

    with pytest.raises(ConfigurationError, match="can log in"):
        await run_db(ctx, obj)

    async with pools.connection(endpoint) as conn:
        state = await pgroles.get_role(conn, rw)
        assert state is not None and state.can_login


async def test_a_database_the_operator_creates_is_not_adopted(ctx, k8s, cleanup, unique, pools, endpoint) -> None:
    databases, roles = cleanup
    name = f"adopt_new_{unique}"
    databases.append(name)
    roles.extend([f"{name}_owner", f"{name}_rw", f"{name}_ro"])
    obj = db_resource(name)
    k8s.custom.add(obj, PLURAL_DATABASE)

    status = await run_db(ctx, obj)
    assert status["adopted"] is False
    assert status["managedSchemas"] == ["public"]
    # The database now exists, but status says the operator made it.
    obj["metadata"]["generation"] = 2
    status = await run_db(ctx, obj)
    assert status["adopted"] is False
    # Created databases keep the full defaults: PUBLIC loses CONNECT.
    assert not await _scalar(
        pools, endpoint, None, "SELECT has_database_privilege('public', %s, 'CONNECT')", name
    )


async def test_pointing_at_an_existing_database_adopts_it(ctx, k8s, cleanup, legacy: Legacy, unique) -> None:
    databases, roles = cleanup
    first = f"adopt_first_{unique}"
    databases.append(first)
    roles.extend([f"{first}_owner", f"{first}_rw", f"{first}_ro"])
    obj = db_resource(first)
    k8s.custom.add(obj, PLURAL_DATABASE)
    assert (await run_db(ctx, obj))["adopted"] is False

    obj["spec"]["databaseName"] = legacy.database
    obj["spec"]["roles"] = {
        "owner": f"{legacy.database}_owner",
        "readWrite": f"{legacy.database}_rw",
        "readOnly": f"{legacy.database}_ro",
    }
    obj["metadata"]["generation"] = 2
    status = await run_db(ctx, obj)
    assert status["databaseName"] == legacy.database
    assert status["adopted"] is True


async def test_an_owner_the_operator_cannot_act_as_is_reported(ctx, k8s, legacy: Legacy) -> None:
    # A superuser's table: no non-superuser can act as its owner, on any version.
    try:
        superuser_execute("CREATE TABLE app.audit (id int)", database=legacy.database)
    except Exception as exc:  # noqa: BLE001 - no superuser DSN configured
        pytest.skip(f"needs the superuser DSN: {exc}")
    owner = superuser_execute("SELECT current_user")[0][0]
    obj = _resource(legacy)
    k8s.custom.add(obj, PLURAL_DATABASE)

    status = await run_db(ctx, obj)

    assert status["unmanageableOwners"] == [owner]
    assert status["ungrantedObjects"]["count"] == 1
    assert status["ungrantedObjects"]["sample"] == [f"app.audit (owner {owner})"]
    conditions = {c["type"]: c for c in status["conditions"]}
    assert conditions["Synced"]["status"] == "False"
    assert conditions["Synced"]["reason"] == "MultipleIssues"
    # The legacy application's own table still got its grants.
    assert "app.orders" not in str(status["ungrantedObjects"])


def _point_at(obj: dict[str, Any], database: str, generation: int, **spec: Any) -> None:
    obj["spec"] = {"instanceRef": obj["spec"]["instanceRef"], "databaseName": database, **spec}
    obj["metadata"]["generation"] = generation


async def test_pointing_back_at_a_database_it_created_does_not_adopt_it(
    ctx, k8s, cleanup, legacy: Legacy, unique, pools, endpoint
) -> None:
    databases, roles = cleanup
    first = f"adopt_back_{unique}"
    databases.append(first)
    roles.extend([f"{first}_owner", f"{first}_rw", f"{first}_ro"])
    obj = db_resource(first, retentionPolicy="DROP", parameters={"work_mem": "4MB"})
    k8s.custom.add(obj, PLURAL_DATABASE)
    status = await run_db(ctx, obj)
    assert status["createdDatabases"] == [first]
    assert status["managedParameters"] == ["work_mem"]

    # On to the legacy database, which has a work_mem of its own. That the
    # operator set one on the database it came from says nothing about this one.
    _point_at(obj, legacy.database, 2, retentionPolicy="DROP")
    status = await run_db(ctx, obj)
    assert status["adopted"] is True
    assert status["managedParameters"] == []
    async with pools.connection(endpoint) as conn:
        assert (await pgdb.get_database_parameters(conn, legacy.database))["work_mem"] == "8MB"

    # And back: the database is there, but this resource is what created it.
    _point_at(obj, first, 3, retentionPolicy="DROP")
    status = await run_db(ctx, obj)
    assert status["adopted"] is False
    assert status["adoptedAt"] is None
    assert status["createdDatabases"] == [first]
    assert status["retentionPolicy"] == "DROP"

    await teardown_database(ctx, obj)
    async with pools.connection(endpoint) as conn:
        assert await pgdb.get_database(conn, first) is None
        assert await pgdb.get_database(conn, legacy.database) is not None


async def test_a_database_created_after_leaving_an_adopted_one_is_not_adopted(
    ctx, k8s, cleanup, legacy: Legacy, unique, pools, endpoint, monkeypatch
) -> None:
    from pg_operator.errors import ReconcileFailure
    from pg_operator.reconcile import database as reconciler

    obj = _resource(legacy)
    k8s.custom.add(obj, PLURAL_DATABASE)
    assert (await run_db(ctx, obj))["adopted"] is True

    databases, roles = cleanup
    fresh = f"adopt_next_{unique}"
    databases.append(fresh)
    roles.extend([f"{fresh}_owner", f"{fresh}_rw", f"{fresh}_ro"])
    _point_at(obj, fresh, 2)

    async def fail(*_args: Any, **_kwargs: Any) -> None:
        raise ReconcileFailure("the pass fails after CREATE DATABASE")

    with monkeypatch.context() as patched:
        patched.setattr(reconciler, "_ensure_schemas", fail)
        with pytest.raises(ReconcileFailure):
            await run_db(ctx, obj)
    async with pools.connection(endpoint) as conn:
        assert await pgdb.get_database(conn, fresh) is not None
    # Nothing of the adopted database's record is left to be read as this one's.
    assert "adopted" not in obj["status"]
    assert "adoptedAt" not in obj["status"]

    status = await run_db(ctx, obj)
    assert status["adopted"] is False
    assert status["createdDatabases"] == [fresh]
    # A created database gets the full defaults: PUBLIC loses CONNECT.
    assert not await _scalar(
        pools, endpoint, None, "SELECT has_database_privilege('public', %s, 'CONNECT')", fresh
    )


async def test_what_only_an_unusable_owner_may_change_is_reported_not_fatal(
    ctx, k8s, legacy: Legacy, pools, endpoint
) -> None:
    # A superuser's database: no non-superuser can act as its owner, on any
    # version. Its public schema is the owner's too - through pg_database_owner
    # from PostgreSQL 15, and as the bootstrap superuser's before that.
    name = legacy.database
    try:
        owner = superuser_execute("SELECT current_user")[0][0]
    except Exception as exc:  # noqa: BLE001 - no superuser DSN configured
        pytest.skip(f"needs the superuser DSN: {exc}")
    superuser_execute(f'ALTER DATABASE "{name}" OWNER TO "{owner}"')
    try:
        obj = db_resource(
            name,
            schemas=[{"name": "public", "comment": "shared"}, {"name": "app"}],
            extensions=[{"name": "pgcrypto"}],
            connectionLimit=40,
            revokePublicConnect=True,
            comment="adopted",
        )
        k8s.custom.add(obj, PLURAL_DATABASE)

        status = await run_db(ctx, obj)

        assert owner in status["unmanageableOwners"]
        conditions = {c["type"]: c for c in status["conditions"]}
        assert conditions["Synced"]["status"] == "False"
        message = conditions["Synced"]["message"]
        for unapplied in ("connectionLimit 40", "revokePublicConnect", "comment", "comment on schema public"):
            assert unapplied in message, message
        async with pools.connection(endpoint) as conn:
            state = await pgdb.get_database(conn, name)
            assert state is not None and state.connection_limit == -1
            assert await fetch_scalar(
                conn, sql.SQL("SELECT has_database_privilege('public', %s, 'CONNECT')"), (name,)
            )
        # The application's own table still got its grants.
        async with pools.connection(endpoint, name) as conn:
            assert await fetch_scalar(
                conn, sql.SQL("SELECT has_table_privilege(%s, 'app.orders', 'SELECT')"), (f"{name}_ro",)
            )
    finally:
        # Back to the application, so the fixtures can drop what they made.
        superuser_execute(f'ALTER DATABASE "{name}" OWNER TO "{legacy.app}"')



# --- replication between adopted databases ---------------------------------


async def _legacy_on(
    pools: PoolRegistry, side: Endpoint, settings: Settings, database: str, app: str, *statements: str
) -> Endpoint:
    """A database on ``side`` built entirely by its own login ``app``."""
    async with pools.connection(side) as conn:
        await execute(
            conn, sql.SQL("CREATE ROLE {} LOGIN CREATEDB PASSWORD {}").format(sql.Identifier(app), sql.Literal(PASSWORD))
        )
    app_ep = _as(side, app)
    own = PoolRegistry(settings)
    try:
        async with own.connection(app_ep) as conn:
            await execute(conn, sql.SQL("CREATE DATABASE {}").format(sql.Identifier(database)))
        async with own.connection(app_ep, database) as conn:
            for statement in statements:
                await execute(conn, sql.SQL(statement))  # type: ignore[arg-type]
    finally:
        await own.close_all()
    async with pools.connection(side) as conn:
        await execute(conn, sql.SQL("ALTER ROLE {} NOCREATEDB").format(sql.Identifier(app)))
    return app_ep


@pytest.fixture
async def adopted_pair(
    pools, endpoint, target_endpoint, source_from_target, target_from_source, settings, unique
):
    from .conftest import OPERATOR_NS as OP_NS
    from .conftest import World, _force_clean, _instance

    for side in (endpoint, target_endpoint):
        async with pools.connection(side) as conn:
            if (await describe_server(conn)).major_version < 16:
                pytest.skip("replication needs PostgreSQL 16+")

    source_db, target_db = f"adopt_src_{unique}", f"adopt_dst_{unique}"
    src_app, dst_app = f"legacy_src_{unique}", f"legacy_dst_{unique}"
    table = "CREATE TABLE app.orders (id int PRIMARY KEY, note text)"
    src_ep = await _legacy_on(pools, endpoint, settings, source_db, src_app, "CREATE SCHEMA app", table)
    await _legacy_on(pools, target_endpoint, settings, target_db, dst_app, "CREATE SCHEMA app", table)

    from ..fakes import FakeK8sClient

    fake = FakeK8sClient()
    for name, side in (("src", endpoint), ("dst", target_endpoint)):
        fake.core.seed(OP_NS, f"{name}-superuser", {"username": side.username, "password": side.password})
        fake.custom.add(_instance(name, side), "postgresinstances")
    databases = [
        {
            "apiVersion": "postgres.ourcommunity.com.au/v1alpha1",
            "kind": "PostgresDB",
            "metadata": {"name": name, "namespace": "team-a", "generation": 1, "uid": f"{name}-uid"},
            "spec": {"instanceRef": {"name": instance}, "databaseName": database, "schemas": [{"name": "app"}]},
        }
        for name, instance, database in (("legacy", "src", source_db), ("legacy-copy", "dst", target_db))
    ]
    rctx = ReconcileContext(fake, settings=Settings(operator_namespace=OP_NS))  # type: ignore[arg-type]
    for obj in databases:
        fake.custom.add(obj, PLURAL_DATABASE)
        await run_db(rctx, obj)
    replication = {
        "apiVersion": "postgres.ourcommunity.com.au/v1alpha1",
        "kind": "PostgresReplication",
        "metadata": {"name": f"adopt-{unique}", "namespace": "team-a", "generation": 1},
        "spec": {
            "source": {
                "dbRef": {"name": "legacy"},
                "connection": {
                    "host": source_from_target["host"],
                    "port": int(source_from_target.get("port", "5432")),
                    "sslMode": "disable",
                },
            },
            "target": {"dbRef": {"name": "legacy-copy"}},
            "schemas": [{"name": "app"}],
        },
    }
    fake.custom.add(replication, "postgresreplications")
    world = World(
        rctx, fake, pools, endpoint, target_endpoint, source_db, target_db, replication,
        unique=unique, target_from_source=target_from_source,
    )
    try:
        yield world, databases, src_ep, (src_app, dst_app)
    finally:
        from pg_operator.reconcile.replication import teardown_replication

        from ..conftest import drop_database_hard, drop_roles_hard

        if replication.get("status"):
            with contextlib.suppress(Exception):
                await teardown_replication(rctx, replication)
        await rctx.close()
        login = (replication.get("status") or {}).get("source", {}).get("login")
        await _force_clean(pools, target_endpoint, target_db)
        for side, database, app in ((endpoint, source_db, src_app), (target_endpoint, target_db, dst_app)):
            async with pools.connection(side) as conn:
                server = await describe_server(conn)
                await pgroles.ensure_self_membership(conn, app, per_grant_options=server.supports_per_grant_options)
            await drop_database_hard(pools, side, database)
            await drop_roles_hard(pools, side, [f"{database}_owner", f"{database}_rw", f"{database}_ro", app])
        if login and login != endpoint.username:
            superuser_execute(f'DROP ROLE IF EXISTS "{login}"')


@pytest.mark.replication
async def test_replication_between_adopted_databases(adopted_pair, settings) -> None:
    world, databases, src_ep, (src_app, dst_app) = adopted_pair
    assert all(obj["status"]["adopted"] for obj in databases)
    # A superuser's table on the source - no non-superuser can act as its owner -
    # with a replica the managing role owns on the target.
    superuser_execute("CREATE TABLE app.audit (id int PRIMARY KEY)", database=world.source_db)
    async with world.pools.connection(world.target, world.target_db) as conn:
        await execute(conn, sql.SQL("CREATE TABLE app.audit (id int PRIMARY KEY)"))

    status = await world.run()

    # The legacy application's table replicates; only the superuser's is held back.
    # Its RO group lacks SELECT and the managing role its owner's rights; the
    # first gate to fail is the one reported.
    excluded = world.excluded()
    assert set(excluded) == {"app.audit"}, status
    assert excluded["app.audit"] in {"SourceTableNotReadable", "SourceTableNotOwned"}
    own = PoolRegistry(settings)
    try:
        async with own.connection(src_ep, world.source_db) as conn:
            await execute(conn, sql.SQL("INSERT INTO app.orders VALUES (1, 'streamed')"))
    finally:
        await own.close_all()
    await world.eventually("SELECT count(*) FROM app.orders", 1, "the row to stream")

    # And neither end's ownership moved.
    async with world.pools.connection(world.source, world.source_db) as conn:
        assert await fetch_scalar(
            conn, sql.SQL("SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'app.orders'::regclass")
        ) == src_app
    assert await world.target_value(
        "SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'app.orders'::regclass"
    ) == dst_app
