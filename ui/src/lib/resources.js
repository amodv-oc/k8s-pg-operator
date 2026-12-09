/**
 * Derivations over the API's response models.
 *
 * These exist because the interesting facts about a PostgresDB are *relations
 * between* its status lists, not any single field.
 */

/**
 * One row per schema the operator knows of, tagged with how it stands.
 *
 * The lists a PostgresDB reports overlap deliberately, and telling them apart
 * is the whole point of the view:
 *
 *   managed    declared in the spec; the operator created it and grants on it
 *   adopted    declared in the spec, but it was already there when the database
 *              was adopted - granted on, never re-owned, never dropped
 *   orphaned   managed once, no longer declared, kept because retention is RETAIN
 *   unmanaged  present on the server but never created here - never touched,
 *              not even under DROP
 *   unowned    exists, but its owner is not the database's owner group, so
 *              the operator cannot set default privileges on it
 *   missing    declared and recorded as managed, but not observed on the
 *              server - it was dropped behind the operator's back and the
 *              next pass will recreate it
 */
export function schemaRows(db) {
  const managed = new Set(db.managed_schemas ?? [])
  const adopted = new Set(db.adopted_schemas ?? [])
  const observed = new Set(db.observed_schemas ?? [])
  const orphaned = new Set(db.orphaned_schemas ?? [])
  const unmanaged = new Set(db.unmanaged_schemas ?? [])
  const unowned = new Set(db.unowned_schemas ?? [])

  const names = [...new Set([...managed, ...adopted, ...observed, ...orphaned, ...unmanaged])]
  names.sort()

  return names.map((name) => ({
    name,
    present: observed.has(name),
    unowned: unowned.has(name),
    grants: db.schema_grants?.[name] ?? [],
    state: schemaState({
      managed: managed.has(name),
      adopted: adopted.has(name),
      present: observed.has(name),
      orphaned: orphaned.has(name),
      unmanaged: unmanaged.has(name),
      unowned: unowned.has(name),
    }),
  }))
}

function schemaState({ managed, adopted, present, orphaned, unmanaged, unowned }) {
  if (orphaned) return 'orphaned'
  if (unmanaged) return 'unmanaged'
  if (adopted) return 'adopted'
  if (managed && !present) return 'missing'
  if (unowned) return 'unowned'
  return managed ? 'managed' : 'observed'
}

/**
 * Same idea for extensions, which have no ownership or grant dimension.
 *
 * `status.observedExtensions` reports `name@version` while managedExtensions
 * and orphanedExtensions carry bare names, so the version has to be split off
 * before the three lists can be compared - and it is worth showing once it is.
 */
export function extensionRows(db) {
  const managed = new Set(db.managed_extensions ?? [])
  const adopted = new Set(db.adopted_extensions ?? [])
  const orphaned = new Set(db.orphaned_extensions ?? [])

  const versions = new Map()
  for (const entry of db.observed_extensions ?? []) {
    const at = entry.lastIndexOf('@')
    if (at > 0) versions.set(entry.slice(0, at), entry.slice(at + 1))
    else versions.set(entry, null)
  }

  const names = [...new Set([...managed, ...versions.keys(), ...orphaned])]
  names.sort()

  return names.map((name) => {
    const present = versions.has(name)
    return {
      name,
      version: versions.get(name) ?? null,
      present,
      state: extensionState({
        managed: managed.has(name),
        adopted: adopted.has(name),
        orphaned: orphaned.has(name),
        present,
      }),
    }
  })
}

function extensionState({ managed, adopted, orphaned, present }) {
  if (orphaned) return 'orphaned'
  if (adopted) return 'adopted'
  if (managed) return present ? 'managed' : 'missing'
  return 'observed'
}

export const STATE_META = {
  managed: { tone: 'Ready', label: 'managed', hint: 'declared and reconciled' },
  adopted: {
    tone: 'Ready',
    label: 'adopted',
    hint: 'declared, and already there when the database was adopted; granted on, but its owner is kept and it is never dropped',
  },
  observed: {
    tone: 'Unknown',
    label: 'observed',
    hint: 'seen on the server, not recorded as managed',
  },
  orphaned: {
    tone: 'Drifted',
    label: 'orphaned',
    hint: 'no longer declared; retained because retentionPolicy is RETAIN',
  },
  unmanaged: {
    tone: 'Paused',
    label: 'unmanaged',
    hint: 'created outside the operator; never modified or dropped',
  },
  unowned: {
    tone: 'Unreachable',
    label: 'unowned',
    hint: 'not owned by the owner group, so default privileges cannot be set',
  },
  missing: {
    tone: 'Failed',
    label: 'missing',
    hint: 'recorded as managed but absent; the next pass recreates it',
  },
}

/**
 * The store emits attention entries as `Kind/name is Phase: message` or
 * `Kind/ns/name retains orphaned object(s): ...`. Splitting the reference back
 * out turns each line into a link instead of a dead string, and lifting the
 * phase out of the sentence lets the row carry the same pill the resource
 * wears everywhere else - the phase is then stated once, in colour, rather
 * than twice in prose.
 */
const PHASES = new Set([
  'Ready',
  'Drifted',
  'Degraded',
  'Pending',
  'Paused',
  'Failed',
  'Unreachable',
  'Unknown',
])

function splitPhase(text) {
  // `is <Phase>` optionally followed by `: <message>`.
  const match = /^is (\w+)(?::\s*([\s\S]*))?$/.exec(text)
  if (match && PHASES.has(match[1])) {
    return { phase: match[1], text: match[2] ?? '' }
  }
  // The retained-orphans line is reported against a resource that reconciled;
  // what diverges is the live state, which is exactly what Drifted means.
  if (text.startsWith('retains orphaned object(s)')) {
    return { phase: 'Drifted', text }
  }
  return { phase: null, text }
}

/** Namespaced kinds, and the dashboard section each one's page lives under. */
const NAMESPACED_SECTIONS = {
  PostgresDB: 'databases',
  PostgresUser: 'users',
  PostgresReplication: 'replications',
}

export function parseAttention(entry) {
  const space = entry.indexOf(' ')
  if (space === -1) return { text: entry, phase: null }

  const ref = entry.slice(0, space)
  const parts = ref.split('/')
  const { phase, text } = splitPhase(entry.slice(space + 1))

  if (parts[0] === 'PostgresInstance' && parts.length === 2) {
    return { kind: parts[0], ref, text, phase, name: parts[1], to: `/instances/${parts[1]}` }
  }
  if (NAMESPACED_SECTIONS[parts[0]] && parts.length === 3) {
    const [kind, namespace, name] = parts
    return {
      kind,
      ref,
      text,
      phase,
      namespace,
      name,
      to: `/${NAMESPACED_SECTIONS[kind]}/${namespace}/${name}`,
    }
  }
  return { text: entry, phase: null }
}

/** pg_subscription_rel.srsubstate, as words. */
export const SYNC_STATES = {
  i: { label: 'queued', tone: 'Pending', hint: 'waiting for its initial copy to start' },
  d: { label: 'copying', tone: 'Pending', hint: 'initial copy in progress' },
  f: { label: 'syncing', tone: 'Pending', hint: 'copy done; catching up with the stream' },
  s: { label: 'syncing', tone: 'Pending', hint: 'handing over to the apply worker' },
  r: { label: 'ready', tone: 'Ready', hint: 'streaming' },
}

/**
 * Every table a replication knows of, in one list: what it subscribes (with
 * its sync state), what it holds back (with the reason and remedy), and the
 * warnings on published tables - so the grid can show each table once.
 */
export function replicationTableRows(replication) {
  const rows = new Map()
  for (const { table, state } of replication.subscribed_tables ?? []) {
    rows.set(table, { table, sync: state, issues: [], warnings: [] })
  }
  for (const table of replication.published_tables ?? []) {
    if (!rows.has(table)) rows.set(table, { table, sync: null, issues: [], warnings: [] })
  }
  for (const issue of replication.excluded_tables ?? []) {
    const row = rows.get(issue.table) ?? { table: issue.table, sync: null, issues: [], warnings: [] }
    row.issues.push(issue)
    rows.set(issue.table, row)
  }
  for (const warning of replication.table_warnings ?? []) {
    const row = rows.get(warning.table) ?? { table: warning.table, sync: null, issues: [], warnings: [] }
    row.warnings.push(warning)
    rows.set(warning.table, row)
  }
  return [...rows.values()].sort((a, b) => a.table.localeCompare(b.table))
}
