import { Anchor, Grid, SimpleGrid, Stack } from '@mantine/core'
import {
  ArrowsLeftRightIcon,
  ChecksIcon,
  DatabaseIcon,
  HardDrivesIcon,
  PulseIcon,
  UsersIcon,
  WarningIcon,
} from '@phosphor-icons/react'
import { Link } from 'react-router-dom'

import { ErrorState } from '../components/ErrorState'
import { HealthRows } from '../components/HealthRows'
import { NoRows } from '../components/NoRows'
import { Page } from '../components/Page'
import { PageHeader } from '../components/PageHeader'
import { Panel } from '../components/Panel'
import { PhaseBadge } from '../components/PhaseBadge'
import { PhaseSummaryCard } from '../components/PhaseSummaryCard'
import { RelativeTime } from '../components/RelativeTime'
import { TableSkeleton } from '../components/TableSkeleton'
import { INK, mark } from '../lib/marks'
import { phaseTone } from '../lib/phase'
import { useOverview } from '../lib/queries'
import { parseAttention } from '../lib/resources'
import classes from './Overview.module.css'

/** The edge colour of an attention row, by its phase's tone. */
const EDGE = {
  red: 'var(--state-danger)',
  yellow: 'var(--state-warning)',
  gray: 'var(--border-strong)',
  accent: 'var(--border-accent)',
}

/**
 * The one sentence the overview exists to say.
 *
 * Deliberately the count of *entries* rather than of resources: one database
 * can appear once however many objects it is retaining, which is what the list
 * below shows, so the two numbers have to agree.
 */
function headline(data) {
  if (!data) return 'Reading resource status…'
  const total = ['instances', 'databases', 'users', 'replications'].reduce(
    (sum, kind) => sum + (data[kind]?.total ?? 0),
    0,
  )
  if (!total) return 'Nothing is registered yet.'
  if (data.healthy) {
    return total === 1 ? 'The one registered resource is reconciled.' : `All ${total} resources are reconciled.`
  }
  return `${data.attention.length} of ${total} resources need attention.`
}

function AttentionRow({ entry }) {
  const item = parseAttention(entry)
  const { color, icon: Icon = WarningIcon, weight = 'fill' } = item.phase
    ? mark(phaseTone(item.phase))
    : { color: 'yellow', icon: WarningIcon, weight: 'fill' }

  return (
    <div className={classes.row} style={{ '--row-edge': EDGE[color] }}>
      <span className={classes.icon} aria-hidden="true">
        <Icon size={16} weight={weight} color={INK[color]} />
      </span>
      <span className={classes.text}>
        {item.to && (
          <Anchor component={Link} to={item.to} className={classes.ref}>
            {item.ref}
          </Anchor>
        )}{' '}
        {item.text}
      </span>
      {item.phase && <PhaseBadge phase={item.phase} />}
    </div>
  )
}

export function Overview() {
  const { data, isPending, isError, error } = useOverview()

  return (
    <Page>
      <PageHeader
        title="Overview"
        subtitle={headline(data)}
        actions={data && <>Updated <RelativeTime value={data.generated_at} fz="sm" c="dimmed" /></>}
      />

      {isError && <ErrorState error={error} />}

      {isPending && !isError && <TableSkeleton rows={5} />}

      {data && (
        <Stack gap="md">
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md">
            <PhaseSummaryCard title="Instances" icon={HardDrivesIcon} counts={data.instances} to="/instances" />
            <PhaseSummaryCard title="Databases" icon={DatabaseIcon} counts={data.databases} to="/databases" />
            <PhaseSummaryCard title="Users" icon={UsersIcon} counts={data.users} to="/users" />
            <PhaseSummaryCard
              title="Replications"
              icon={ArrowsLeftRightIcon}
              counts={data.replications}
              to="/replications"
            />
          </SimpleGrid>

          <Grid gutter="md">
            <Grid.Col span={{ base: 12, md: 8 }}>
              <Panel
                title="Needs attention"
                icon={WarningIcon}
                description="Anything not Ready or Paused, a Degraded replication included, plus databases retaining orphaned objects."
                bleed={!data.healthy}
                h="100%"
              >
                {data.healthy ? (
                  <NoRows
                    icon={<ChecksIcon size={18} weight="bold" />}
                    title="Everything is reconciled"
                    description="No resource is reporting a problem and nothing is being retained as an orphan."
                  />
                ) : (
                  data.attention.map((entry) => <AttentionRow key={entry} entry={entry} />)
                )}
              </Panel>
            </Grid.Col>
            <Grid.Col span={{ base: 12, md: 4 }}>
              <Panel
                title="State API"
                icon={PulseIcon}
                description="Ready only when the Kubernetes API answers and every CRD is installed."
                h="100%"
              >
                <HealthRows />
              </Panel>
            </Grid.Col>
          </Grid>
        </Stack>
      )}
    </Page>
  )
}
