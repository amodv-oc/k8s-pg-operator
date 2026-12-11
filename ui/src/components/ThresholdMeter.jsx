import { Group, Stack, Text, Tooltip } from '@mantine/core'
import { CheckCircleIcon, WarningIcon, WarningOctagonIcon } from '@phosphor-icons/react'

import classes from './ThresholdMeter.module.css'

/**
 * A replication's lag recovers only once below this share of its threshold -
 * the operator's own hysteresis - so the meter warns from the same point.
 */
const RECOVERY = 0.8

/**
 * Severity as a status scale: good, warning, serious. Never colour alone - each
 * carries an icon and a word, and the measurement itself is plain text. The
 * fill is a data mark, so it reads the chart outcome steps, not a surface.
 */
const SEVERITY = {
  within: { fill: 'var(--viz-healthy)', ink: 'var(--text-accent-soft)', icon: CheckCircleIcon, word: 'Within threshold' },
  near: { fill: 'var(--viz-degraded)', ink: 'var(--text-body)', icon: WarningIcon, word: 'Near threshold' },
  over: { fill: 'var(--viz-failed)', ink: 'var(--text-danger)', icon: WarningOctagonIcon, word: 'Over threshold' },
}

/**
 * One measurement against its alerting threshold - a meter, not a chart. A
 * value over its threshold fills the track and says by how much, rather than
 * drawing past the end.
 */
export function ThresholdMeter({ label, value, display, limit, limitDisplay }) {
  if (value === null || value === undefined) {
    return (
      <Stack gap={6}>
        <Text fz="sm" c="dimmed">
          {label}
        </Text>
        <Text fz="sm" c="dimmed">
          Not measured yet
        </Text>
      </Stack>
    )
  }

  const ratio = limit > 0 ? value / limit : 0
  const severity = ratio > 1 ? 'over' : ratio > RECOVERY ? 'near' : 'within'
  const { fill, ink, icon: Icon, word } = SEVERITY[severity]
  const percent = Math.round(ratio * 100)

  return (
    <Stack gap={6} style={{ '--meter-fill': fill }}>
      <Group justify="space-between" align="baseline" wrap="nowrap">
        <Text fz="sm" c="dimmed">
          {label}
        </Text>
        <Group gap={6} wrap="nowrap">
          <Icon size={14} weight="fill" aria-hidden="true" color={ink} />
          <Text fz="xs" c="dimmed">
            {word}
          </Text>
        </Group>
      </Group>
      <Text className={classes.value}>
        {display}{' '}
        <Text span fz="sm" fw={400} c="dimmed">
          of {limitDisplay}
          {ratio > 1 && ` · ${ratio.toFixed(ratio >= 10 ? 0 : 1)}× the threshold`}
        </Text>
      </Text>
      <Tooltip label={`${Number(value).toLocaleString()} of ${Number(limit).toLocaleString()} bytes (${percent}%)`}>
        <div
          role="meter"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={Math.min(value, limit)}
          aria-valuetext={`${display} of ${limitDisplay}, ${word.toLowerCase()}`}
          className={classes.meter}
        >
          <div className={classes.fill} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
        </div>
      </Tooltip>
    </Stack>
  )
}
