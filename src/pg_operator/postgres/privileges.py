"""The OWNER / RW / RO privilege model.

Each PostgresDB is backed by three NOLOGIN group roles. Login roles never
receive object privileges directly — they are granted membership of a group, so
a privilege fix applies to every member at once and no per-user re-granting is
needed when a schema is added.

    <db>_owner   full DDL on the database and every managed schema
    <db>_rw      USAGE on schemas; SELECT/INSERT/UPDATE/DELETE on tables;
                 USAGE/SELECT on sequences; EXECUTE on routines
    <db>_ro      USAGE on schemas; SELECT on tables and sequences

Grants are applied twice for a reason:

* ``GRANT ... ON ALL TABLES IN SCHEMA`` covers objects that exist *now*.
* ``ALTER DEFAULT PRIVILEGES FOR ROLE <db>_owner`` covers objects created
  *later*. Default privileges are keyed on the creating role, which is why
  members of the owner group get ``role`` set per-database (see
  ``roles.set_default_role_in_database``) — otherwise a migration run by a human
  login role creates tables the RW role cannot see.

Both passes are idempotent, so a periodic reconcile is a no-op in steady state.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

from psycopg import AsyncConnection, sql

from ..errors import InsufficientPrivilege
from .sql import execute, fetch_all, fetch_column, ident, idents

log = logging.getLogger(__name__)

#: Table privileges by access level.
TABLE_PRIVILEGES: dict[str, tuple[str, ...]] = {
    "owner": ("ALL",),
    "readWrite": ("SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES"),
    "readOnly": ("SELECT",),
}

SEQUENCE_PRIVILEGES: dict[str, tuple[str, ...]] = {
    "owner": ("ALL",),
    "readWrite": ("USAGE", "SELECT", "UPDATE"),
    "readOnly": ("SELECT",),
}

ROUTINE_PRIVILEGES: dict[str, tuple[str, ...]] = {
    "owner": ("ALL",),
    "readWrite": ("EXECUTE",),
    "readOnly": ("EXECUTE",),
}

TYPE_PRIVILEGES: dict[str, tuple[str, ...]] = {
    "owner": ("ALL",),
    "readWrite": ("USAGE",),
    "readOnly": ("USAGE",),
}


@dataclass(frozen=True, slots=True)
class GroupRoles:
    """The three group roles backing one database."""

    owner: str
    read_write: str
    read_only: str

    @classmethod
    def from_mapping(cls, mapping: dict[str, str]) -> GroupRoles:
        return cls(
            owner=mapping["owner"],
            read_write=mapping["readWrite"],
            read_only=mapping["readOnly"],
        )

    def as_mapping(self) -> dict[str, str]:
        return {
            "owner": self.owner,
            "readWrite": self.read_write,
            "readOnly": self.read_only,
        }

    def for_level(self, level_key: str) -> str:
        return self.as_mapping()[level_key]

    @property
    def all(self) -> list[str]:
        return [self.owner, self.read_write, self.read_only]

    @property
    def readers(self) -> list[str]:
        """Roles that read but do not own — the ones needing explicit grants."""
        return [self.read_write, self.read_only]


@dataclass(frozen=True, slots=True)
class GrantOptions:
    """Knobs from PostgresDB.spec that change how grants are issued."""

    revoke_public_schema_create: bool = True
    grant_execute_to_read_only: bool = True
    #: PostgreSQL >= 15 already denies PUBLIC CREATE on the public schema.
    public_schema_locked_by_default: bool = False
    #: An adopted database: a schema-level grant the managing role is refused
    #: (a schema whose owner it cannot act as) is logged and skipped instead of
    #: failing the pass. status.unmanageableOwners and schemaGrants report it.
    tolerate_denied_schema_grants: bool = False


async def apply_schema_privileges(
    conn: AsyncConnection,
    schema: str,
    roles: GroupRoles,
    options: GrantOptions,
) -> None:
    """Grant schema and object privileges for all three group roles.

    Runs against the target database. Safe to re-run: PostgreSQL treats a
    duplicate GRANT as a no-op.
    """
    statements: list[sql.Composed] = []
    if options.revoke_public_schema_create and not (
        schema == "public" and options.public_schema_locked_by_default
    ):
        # PUBLIC holds CREATE on `public` before PostgreSQL 15; leaving it means
        # any role that can connect can create objects outside the model.
        statements.append(
            sql.SQL("REVOKE CREATE ON SCHEMA {} FROM PUBLIC").format(ident(schema))
        )
    statements.append(
        sql.SQL("GRANT ALL ON SCHEMA {} TO {}").format(ident(schema), ident(roles.owner))
    )
    statements.append(
        sql.SQL("GRANT USAGE ON SCHEMA {} TO {}").format(ident(schema), idents(roles.readers))
    )
    for statement in statements:
        try:
            await execute(conn, statement)
        except InsufficientPrivilege as exc:
            if not options.tolerate_denied_schema_grants:
                raise
            log.warning("skipped on schema %s: %s", schema, exc)

    for level_key, role in (("readWrite", roles.read_write), ("readOnly", roles.read_only)):
        await _grant_existing_objects(conn, schema, role, level_key, options)


async def _grant_existing_objects(
    conn: AsyncConnection,
    schema: str,
    role: str,
    level_key: str,
    options: GrantOptions,
) -> None:
    await _grant_relations(conn, schema, role, TABLE_PRIVILEGES[level_key], sequences=False)
    await _grant_relations(conn, schema, role, SEQUENCE_PRIVILEGES[level_key], sequences=True)
    if level_key == "readWrite" or options.grant_execute_to_read_only:
        try:
            await execute(
                conn,
                sql.SQL("GRANT {} ON ALL FUNCTIONS IN SCHEMA {} TO {}").format(
                    _privilege_list(ROUTINE_PRIVILEGES[level_key]), ident(schema), ident(role)
                ),
            )
        except InsufficientPrivilege as exc:
            # A routine whose owner the managing role cannot act as, and that
            # PUBLIC cannot execute either. EXECUTE belongs to PUBLIC by
            # default, so this is rare; the rest of the matrix still applies.
            log.warning("cannot grant EXECUTE on every routine in %s to %s: %s", schema, role, exc)


#: relkinds ``GRANT ... ON ALL TABLES`` covers, and the one for sequences.
_TABLE_KINDS = ["r", "p", "v", "m", "f"]
_SEQUENCE_KINDS = ["S"]


async def _grant_relations(
    conn: AsyncConnection,
    schema: str,
    role: str,
    privileges: tuple[str, ...],
    *,
    sequences: bool,
) -> None:
    """``GRANT ... ON ALL TABLES|SEQUENCES IN SCHEMA``, or as much of it as is allowed.

    ``ON ALL`` fails outright when the managing role holds no privilege at all
    on one relation - a table some role it cannot act as owns - which on an
    adopted database would block every other grant. It then falls back to
    naming each relation whose owner it can act as; the rest are reported by
    ``ungranted_objects``.
    """
    keyword = sql.SQL("SEQUENCES" if sequences else "TABLES")
    try:
        await execute(
            conn,
            sql.SQL("GRANT {} ON ALL {} IN SCHEMA {} TO {}").format(
                _privilege_list(privileges), keyword, ident(schema), ident(role)
            ),
        )
        return
    except InsufficientPrivilege as exc:
        log.warning(
            "cannot grant on every relation in %s to %s (%s); granting on those "
            "whose owner the managing role can act as",
            schema,
            role,
            exc,
        )
    names = await fetch_column(
        conn,
        sql.SQL(
            """
            SELECT c.relname
              FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = %s AND c.relkind = ANY(%s)
               AND pg_has_role(c.relowner, 'USAGE')
             ORDER BY c.relname
            """
        ),
        (schema, _SEQUENCE_KINDS if sequences else _TABLE_KINDS),
    )
    if not names:
        return
    await execute(
        conn,
        sql.SQL("GRANT {} ON {} {} TO {}").format(
            _privilege_list(privileges),
            sql.SQL("SEQUENCE" if sequences else "TABLE"),
            sql.SQL(", ").join(sql.Identifier(schema, str(name)) for name in names),
            ident(role),
        ),
    )


async def apply_default_privileges(
    conn: AsyncConnection,
    schema: str,
    roles: GroupRoles,
    options: GrantOptions,
    *,
    creators: list[str] | None = None,
) -> None:
    """Set DEFAULT PRIVILEGES so future objects are reachable without re-granting.

    ``creators`` defaults to the owner group alone. Additional creator roles are
    passed when ``setRoleForOwners`` is disabled and owner-group members
    therefore create objects under their own login role.
    """
    for creator in creators or [roles.owner]:
        for level_key, role in (
            ("readWrite", roles.read_write),
            ("readOnly", roles.read_only),
        ):
            await _default_privileges_for(conn, schema, creator, role, level_key, options)


async def _default_privileges_for(
    conn: AsyncConnection,
    schema: str,
    creator: str,
    role: str,
    level_key: str,
    options: GrantOptions,
) -> None:
    prefix = sql.SQL("ALTER DEFAULT PRIVILEGES FOR ROLE {} IN SCHEMA {}").format(
        ident(creator), ident(schema)
    )
    await execute(
        conn,
        sql.SQL("{} GRANT {} ON TABLES TO {}").format(
            prefix, _privilege_list(TABLE_PRIVILEGES[level_key]), ident(role)
        ),
    )
    await execute(
        conn,
        sql.SQL("{} GRANT {} ON SEQUENCES TO {}").format(
            prefix, _privilege_list(SEQUENCE_PRIVILEGES[level_key]), ident(role)
        ),
    )
    if level_key == "readWrite" or options.grant_execute_to_read_only:
        await execute(
            conn,
            sql.SQL("{} GRANT {} ON FUNCTIONS TO {}").format(
                prefix, _privilege_list(ROUTINE_PRIVILEGES[level_key]), ident(role)
            ),
        )
    await execute(
        conn,
        sql.SQL("{} GRANT {} ON TYPES TO {}").format(
            prefix, _privilege_list(TYPE_PRIVILEGES[level_key]), ident(role)
        ),
    )


async def observed_schema_grants(
    conn: AsyncConnection, roles: GroupRoles
) -> dict[str, list[str]]:
    """Schema-level privileges actually held by each group role.

    Reported on status so the effective model is visible without a psql session.
    """
    rows = await fetch_all(
        conn,
        sql.SQL(
            """
            SELECT n.nspname, r.rolname,
                   array_remove(ARRAY[
                     CASE WHEN has_schema_privilege(r.rolname, n.nspname, 'USAGE')
                          THEN 'USAGE' END,
                     CASE WHEN has_schema_privilege(r.rolname, n.nspname, 'CREATE')
                          THEN 'CREATE' END
                   ], NULL)
              FROM pg_namespace n
              CROSS JOIN pg_roles r
             WHERE n.nspname NOT LIKE 'pg\\_%%'
               AND n.nspname <> 'information_schema'
               AND r.rolname = ANY(%s)
             ORDER BY n.nspname, r.rolname
            """
        ),
        (roles.all,),
    )
    grants: dict[str, list[str]] = {}
    for schema_name, role_name, privileges in rows:
        if privileges:
            grants.setdefault(str(schema_name), []).append(
                f"{role_name}:{'+'.join(privileges)}"
            )
    return grants


#: How many ungranted objects ``ungranted_objects`` names; the count is exact.
UNGRANTED_SAMPLE = 20


@dataclass(frozen=True, slots=True)
class UngrantedObjects:
    """Objects the RW or RO group still cannot use, read back from the server."""

    count: int = 0
    sample: tuple[str, ...] = ()
    #: Every owner of an ungranted object, not only the sampled ones.
    owners: tuple[str, ...] = ()


async def ungranted_objects(
    conn: AsyncConnection, schemas: list[str], roles: GroupRoles
) -> UngrantedObjects:
    """Tables and sequences in ``schemas`` the RW or RO group lacks access to.

    A ``GRANT`` by a role that cannot act as the object's owner only warns, so
    the grant pass cannot tell whether it worked. This reads the effective
    privileges back. Each privilege is tested on its own: given a list,
    ``has_table_privilege`` is true when *any* of them is held.
    """
    rows = await fetch_all(
        conn,
        sql.SQL(
            """
            SELECT format('%%I.%%I (owner %%s)', n.nspname, c.relname,
                          pg_get_userbyid(c.relowner)),
                   pg_get_userbyid(c.relowner)
              FROM pg_class c
              JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = ANY(%(schemas)s)
               AND NOT EXISTS (SELECT 1 FROM pg_depend e
                                WHERE e.classid = 'pg_class'::regclass
                                  AND e.objid = c.oid AND e.deptype = 'e')
               AND (
                 (c.relkind IN ('r','p','v','m','f') AND NOT (
                      has_table_privilege(%(ro)s, c.oid, 'SELECT')
                  AND has_table_privilege(%(rw)s, c.oid, 'SELECT')
                  AND has_table_privilege(%(rw)s, c.oid, 'INSERT')
                  AND has_table_privilege(%(rw)s, c.oid, 'UPDATE')
                  AND has_table_privilege(%(rw)s, c.oid, 'DELETE')))
                 OR
                 (c.relkind = 'S' AND NOT (
                      has_sequence_privilege(%(ro)s, c.oid, 'SELECT')
                  AND has_sequence_privilege(%(rw)s, c.oid, 'USAGE')))
               )
             ORDER BY n.nspname, c.relname
            """
        ),
        {"schemas": schemas, "ro": roles.read_only, "rw": roles.read_write},
    )
    names = [str(row[0]) for row in rows]
    return UngrantedObjects(
        count=len(names),
        sample=tuple(names[:UNGRANTED_SAMPLE]),
        owners=tuple(sorted({str(row[1]) for row in rows})),
    )


async def schema_gap_owners(
    conn: AsyncConnection, schemas: list[str], roles: GroupRoles
) -> set[str]:
    """Owners of declared schemas where a group still lacks its schema privileges.

    USAGE for all three groups and CREATE for the owner group, read back as
    effective privileges - so a schema whose grants PUBLIC already covers
    (``public`` before PostgreSQL 15) has no gap, whoever owns it.
    """
    rows = await fetch_column(
        conn,
        sql.SQL(
            """
            SELECT DISTINCT pg_get_userbyid(n.nspowner)
              FROM pg_namespace n
             WHERE n.nspname = ANY(%(schemas)s)
               AND NOT (has_schema_privilege(%(owner)s, n.oid, 'USAGE')
                    AND has_schema_privilege(%(owner)s, n.oid, 'CREATE')
                    AND has_schema_privilege(%(rw)s, n.oid, 'USAGE')
                    AND has_schema_privilege(%(ro)s, n.oid, 'USAGE'))
            """
        ),
        {"schemas": schemas, "owner": roles.owner, "rw": roles.read_write, "ro": roles.read_only},
    )
    return {str(r) for r in rows}


def _privilege_list(privileges: tuple[str, ...]) -> sql.Composable:
    """Render a privilege keyword list. Values come from the tables above only."""
    return sql.SQL(", ").join(sql.SQL(p) for p in privileges)
