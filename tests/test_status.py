"""Condition merging and the phase a resource reports."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from pg_operator import status as st


def test_conditions_render_in_a_stable_order() -> None:
    merged = st.merge_conditions(
        [], [st.no_drift(1), st.ready("ok", 1), st.synced("ok", 1), st.reachable("pg", 1)]
    )
    assert [entry["type"] for entry in merged] == [
        "Ready",
        "Reachable",
        "Synced",
        "Drifted",
    ]


def test_transition_time_is_preserved_while_status_is_unchanged() -> None:
    first = st.merge_conditions([], [st.ready("ok", 1)])
    original = first[0]["lastTransitionTime"]

    # Same status, new message: the transition time must not move.
    second = st.merge_conditions(first, [st.ready("still ok", 2)])
    assert second[0]["lastTransitionTime"] == original
    assert second[0]["message"] == "still ok"
    assert second[0]["observedGeneration"] == 2


def test_transition_time_moves_when_status_flips() -> None:
    ready = st.merge_conditions([], [st.ready("ok", 1)])
    ready[0]["lastTransitionTime"] = "2020-01-01T00:00:00Z"

    failed = st.merge_conditions(ready, [st.not_ready("ConnectionFailed", "down", 2)])
    assert failed[0]["lastTransitionTime"] != "2020-01-01T00:00:00Z"
    assert failed[0]["status"] == "False"


def test_unknown_condition_types_are_kept_after_the_known_ones() -> None:
    merged = st.merge_conditions(
        [{"type": "Custom", "status": "True", "lastTransitionTime": "x"}],
        [st.ready("ok", 1)],
    )
    assert [entry["type"] for entry in merged] == ["Ready", "Custom"]


def test_phase_ready() -> None:
    conditions = st.merge_conditions([], [st.ready("ok", 1), st.no_drift(1)])
    assert st.phase_from_conditions(conditions) == "Ready"


def test_phase_drifted_takes_precedence_over_ready() -> None:
    """A retained orphan is still a working resource, but must be visible."""
    conditions = st.merge_conditions(
        [], [st.ready("ok", 1), st.drifted("schema audit retained", 1)]
    )
    assert st.phase_from_conditions(conditions) == "Drifted"


def test_phase_unreachable_when_the_server_is_down() -> None:
    conditions = st.merge_conditions(
        [],
        [
            st.unreachable("ConnectionFailed", "timeout", 1),
            st.not_ready("ConnectionFailed", "timeout", 1),
        ],
    )
    assert st.phase_from_conditions(conditions) == "Unreachable"


def test_phase_failed_for_a_non_connectivity_failure() -> None:
    conditions = st.merge_conditions(
        [], [st.reachable("pg 16", 1), st.not_ready("ConfigurationError", "bad spec", 1)]
    )
    assert st.phase_from_conditions(conditions) == "Failed"


def test_phase_pending_when_readiness_is_undecided() -> None:
    """Ready=Unknown is "more to do than this version can do", not a failure."""
    earlier = st.merge_conditions([], [st.not_ready("ConfigurationError", "bad spec", 1)])
    conditions = st.merge_conditions(earlier, [st.pending("AwaitingReconciler", "valid", 2)])
    assert st.phase_from_conditions(conditions) == "Pending"


def test_phase_paused() -> None:
    conditions = [st.condition("Ready", "False", "Paused", "suspended")]
    assert st.phase_from_conditions(conditions) == "Paused"


def test_phase_pending_without_a_ready_condition() -> None:
    assert st.phase_from_conditions([]) == "Pending"


def test_message_is_truncated_rather_than_rejected() -> None:
    entry = st.not_ready("Boom", "x" * 40_000, 1)
    assert len(entry["message"]) == 32_000


def test_timestamp_is_rfc3339_utc() -> None:
    value = st.now()
    assert value.endswith("Z")
    assert len(value) == 20


# ---------------------------------------------------------------------------
# database divergence reporting
# ---------------------------------------------------------------------------


def _db_status(**result_kwargs: object) -> dict[str, Any]:
    """Build a PostgresDB status from a synthetic reconcile result."""
    from pg_operator.postgres.privileges import GroupRoles
    from pg_operator.reconcile.database import DatabaseResult, build_status

    result = DatabaseResult(
        database="orders",
        roles=GroupRoles(owner="orders_owner", read_write="orders_rw", read_only="orders_ro"),
        **result_kwargs,  # type: ignore[arg-type]
    )
    instance = SimpleNamespace(
        name="pg16",
        display="pg16:5432",
        server=SimpleNamespace(version="16.15"),
    )
    return build_status(result, instance, None, 1)  # type: ignore[arg-type]


def _by_type(status: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {c["type"]: c for c in status["conditions"]}


def test_no_divergence_reports_in_sync() -> None:
    conditions = _by_type(_db_status())
    assert conditions["Drifted"]["status"] == "False"
    assert conditions["Synced"]["status"] == "True"


def test_retained_orphans_drift_but_do_not_clear_synced() -> None:
    """An orphan the policy forbids dropping is drift, not an unsatisfiable spec."""
    status = _db_status(orphaned_schemas=["legacy"], retention="RETAIN")
    conditions = _by_type(status)
    assert conditions["Drifted"]["reason"] == "RetainedOrphans"
    assert "nothing was dropped" in conditions["Drifted"]["message"]
    assert conditions["Synced"]["status"] == "True"
    assert status["phase"] == "Drifted"


def test_denied_parameter_names_itself_in_both_conditions() -> None:
    status = _db_status(denied_parameters=["parameter log_min_duration_statement ..."])
    conditions = _by_type(status)
    assert conditions["Drifted"]["reason"] == "ParameterDenied"
    assert conditions["Synced"]["reason"] == "ParameterDenied"
    # The pass still completed, so the resource is usable.
    assert conditions["Ready"]["status"] == "True"
    assert status["deniedParameters"] == ["parameter log_min_duration_statement ..."]


def test_unowned_schema_names_itself() -> None:
    conditions = _by_type(_db_status(unowned_schemas=["public"]))
    assert conditions["Drifted"]["reason"] == "SchemaNotOwned"
    assert conditions["Synced"]["reason"] == "SchemaNotOwned"


def test_several_causes_collapse_to_multiple_issues() -> None:
    """Each cause must survive into the message, not be hidden by the first."""
    conditions = _by_type(
        _db_status(unowned_schemas=["public"], denied_parameters=["parameter x denied"])
    )
    assert conditions["Drifted"]["reason"] == "MultipleIssues"
    assert conditions["Synced"]["reason"] == "MultipleIssues"
    assert "public" in conditions["Synced"]["message"]
    assert "parameter x denied" in conditions["Synced"]["message"]


# ---------------------------------------------------------------------------
# parameter application degrades rather than aborting
# ---------------------------------------------------------------------------


async def test_denied_parameter_does_not_stop_the_others() -> None:
    """One unsettable parameter must not cost the rest of the pass.

    The refusal is a permanent fact about the server's grant state, so retrying
    the whole database - schemas, extensions and grants included - would never
    make progress.
    """
    import pg_operator.postgres.database as pgdb
    from pg_operator.errors import InsufficientPrivilege

    attempted: list[str] = []

    async def fake_execute(conn: object, statement: object, *a: object, **kw: object) -> None:
        rendered = str(statement)
        attempted.append(rendered)
        if "log_min_duration_statement" in rendered:
            raise InsufficientPrivilege("permission denied to set parameter")

    original = pgdb.execute
    pgdb.execute = fake_execute  # type: ignore[assignment]
    try:
        outcome = await pgdb.apply_database_parameters(
            None,  # type: ignore[arg-type]
            "orders",
            {"log_min_duration_statement": "500", "statement_timeout": "30000"},
            {"work_mem": "64MB"},
        )
    finally:
        pgdb.execute = original  # type: ignore[assignment]

    assert outcome.changes == ["set statement_timeout=30000", "reset work_mem"]
    assert len(outcome.denied) == 1
    assert "log_min_duration_statement" in outcome.denied[0]
    # Every statement was still attempted; the refusal did not short-circuit.
    assert len(attempted) == 3


def test_created_database_reports_not_adopted() -> None:
    status = _db_status(created=True, database_owner="orders_owner")
    assert status["adopted"] is False
    assert status["adoptedAt"] is None
    assert status["databaseOwner"] == "orders_owner"
    assert status["adoptedSchemas"] == []
    assert status["ungrantedObjects"] == {"count": 0, "sample": []}


def test_status_keeps_the_names_the_resource_created() -> None:
    assert _db_status(created_databases=["orders"])["createdDatabases"] == ["orders"]


def test_adopted_database_reports_adoption_and_stays_synced() -> None:
    status = _db_status(
        adopted=True,
        adopted_at="2026-12-09T00:00:00Z",
        database_owner="legacy_app",
        adopted_schemas=["app", "public"],
        adopted_extensions=["pgcrypto"],
        managed_parameters=["work_mem"],
    )
    assert status["adopted"] is True
    assert status["adoptedAt"] == "2026-12-09T00:00:00Z"
    assert status["databaseOwner"] == "legacy_app"
    assert status["adoptedSchemas"] == ["app", "public"]
    assert status["adoptedExtensions"] == ["pgcrypto"]
    assert status["managedParameters"] == ["work_mem"]
    conditions = _by_type(status)
    assert conditions["Synced"]["status"] == "True"
    assert conditions["Drifted"]["status"] == "False"
    assert status["phase"] == "Ready"


def test_ungranted_objects_block_synced() -> None:
    from pg_operator.postgres.privileges import UngrantedObjects

    sample = tuple(f"app.t{i} (owner someone)" for i in range(20))
    status = _db_status(ungranted=UngrantedObjects(count=25, sample=sample))
    conditions = _by_type(status)
    assert conditions["Synced"]["status"] == "False"
    assert conditions["Synced"]["reason"] == "ObjectsNotGranted"
    assert conditions["Drifted"]["reason"] == "ObjectsNotGranted"
    assert "25 object(s)" in conditions["Drifted"]["message"]
    assert conditions["Drifted"]["message"].endswith("and more")
    assert status["ungrantedObjects"]["count"] == 25
    assert len(status["ungrantedObjects"]["sample"]) == 20


def test_unmanageable_owner_blocks_synced_and_names_the_owner() -> None:
    status = _db_status(adopted=True, unmanageable_owners=["rdsadmin"])
    conditions = _by_type(status)
    assert conditions["Synced"]["status"] == "False"
    assert conditions["Synced"]["reason"] == "OwnerNotManageable"
    assert "rdsadmin" in conditions["Synced"]["message"]
    assert status["unmanageableOwners"] == ["rdsadmin"]


def test_settings_only_the_owner_may_change_block_synced_and_are_named() -> None:
    status = _db_status(
        adopted=True,
        unmanageable_owners=["rdsadmin"],
        owner_denied=["connectionLimit 40", "comment", "comment on schema app"],
    )
    conditions = _by_type(status)
    assert conditions["Synced"]["status"] == "False"
    assert conditions["Synced"]["reason"] == "OwnerNotManageable"
    assert "rdsadmin" in conditions["Synced"]["message"]
    assert "connectionLimit 40, comment, comment on schema app" in conditions["Synced"]["message"]


def test_a_refused_schema_comment_alone_is_reported() -> None:
    # Its owner already gives PUBLIC everything, so it is not listed as unmanageable.
    conditions = _by_type(_db_status(adopted=True, owner_denied=["comment on schema app"]))
    assert conditions["Synced"]["reason"] == "OwnerNotManageable"
    assert "comment on schema app" in conditions["Synced"]["message"]


# ---------------------------------------------------------------------------
# the adoption decision
# ---------------------------------------------------------------------------

_EXISTS = SimpleNamespace(owner="legacy_app")


def _decide(status: dict[str, Any], database: str, *, exists: bool) -> Any:
    from pg_operator.reconcile.database import _decide_adoption

    return _decide_adoption(status, database, _EXISTS if exists else None)  # type: ignore[arg-type]


def test_a_first_pass_creates_a_missing_database_and_adopts_an_existing_one() -> None:
    created = _decide({}, "orders", exists=False)
    assert (created.adopted, created.decided, created.created) == (False, True, ["orders"])

    adopted = _decide({}, "orders", exists=True)
    assert (adopted.adopted, adopted.decided, adopted.created) == (True, True, [])
    assert adopted.adopted_at


def test_a_recorded_decision_stands() -> None:
    created = _decide({"databaseName": "orders", "createdDatabases": ["orders"]}, "orders", exists=True)
    assert (created.adopted, created.decided) == (False, False)

    status = {"databaseName": "orders", "adopted": True, "adoptedAt": "2026-12-09T00:00:00Z"}
    adopted = _decide(status, "orders", exists=True)
    assert (adopted.adopted, adopted.adopted_at, adopted.decided) == (True, "2026-12-09T00:00:00Z", False)


def test_a_resource_reconciled_before_adoption_existed_created_its_database() -> None:
    decision = _decide({"databaseName": "orders"}, "orders", exists=True)
    assert (decision.adopted, decision.decided, decision.created) == (False, False, ["orders"])


def test_pointing_back_at_a_database_the_resource_created_does_not_adopt_it() -> None:
    # orders was created, the resource moved to orders_v2, and now moves back.
    status = {"databaseName": "orders_v2", "createdDatabases": ["orders", "orders_v2"]}
    decision = _decide(status, "orders", exists=True)
    assert (decision.adopted, decision.adopted_at, decision.decided) == (False, None, True)

    # The same when the first name was recorded before createdDatabases existed.
    moved = _decide({"databaseName": "orders"}, "orders_v2", exists=False)
    assert moved.created == ["orders", "orders_v2"]
    assert _decide({"databaseName": "orders_v2", "createdDatabases": moved.created}, "orders", exists=True).adopted is False


def test_an_adopted_database_is_adopted_again_after_a_detour() -> None:
    # legacy was adopted, never created: coming back to it adopts it afresh.
    status = {"databaseName": "orders", "createdDatabases": ["orders"]}
    decision = _decide(status, "legacy", exists=True)
    assert (decision.adopted, decision.decided, decision.created) == (True, True, ["orders"])


async def test_recording_a_decision_clears_what_the_previous_database_left() -> None:
    from pg_operator.constants import PLURAL_DATABASE
    from pg_operator.reconcile.database import _record_adoption

    from .fakes import FakeK8sClient

    k8s = FakeK8sClient()
    obj = {
        "metadata": {"name": "orders", "namespace": "team-a"},
        "status": {
            "databaseName": "legacy",
            "adopted": True,
            "adoptedAt": "2026-12-09T00:00:00Z",
            "managedSchemas": ["reports"],
            "managedExtensions": ["pgcrypto"],
            "managedParameters": ["work_mem"],
            "phase": "Ready",
        },
    }
    k8s.custom.add(obj, PLURAL_DATABASE)
    decision = _decide(obj["status"], "orders_v2", exists=False)

    await _record_adoption(SimpleNamespace(k8s=k8s), "team-a", "orders", "orders_v2", decision)  # type: ignore[arg-type]

    # A pass that now creates orders_v2 and fails must not find it adopted.
    assert obj["status"] == {"databaseName": "orders_v2", "createdDatabases": ["orders_v2"], "phase": "Ready"}
    retry = _decide(obj["status"], "orders_v2", exists=True)
    assert (retry.adopted, retry.decided) == (False, False)
