import { Badge, Tooltip } from '@mantine/core'

import { mark } from '../lib/marks'
import classes from './Pill.module.css'

/**
 * A toned pill: the design system's StatusPill, on Mantine's Badge.
 *
 * Every status the console shows - a phase, a condition, an access level, a
 * schema's standing, a retention policy - is one of these, and the tone is the
 * only thing that varies. lib/marks.js turns the tone into a wash, an ink and,
 * for a status, a glyph, so a phase never rests on colour alone. `glyph={false}`
 * leaves the glyph off where the word already stands alone.
 *
 * `outline` is for the quiet cases that should register as chrome rather than
 * as status - a retention default, a Secret key, a grant read back verbatim.
 */
export function Pill({ tone = 'Unknown', label, message, variant = 'light', glyph = true, ...props }) {
  const { color, icon: Icon, weight } = mark(tone)

  const pill = (
    <Badge
      component="span"
      color={color}
      variant={variant}
      className={classes.pill}
      leftSection={glyph && Icon ? <Icon size={12} weight={weight} aria-hidden="true" /> : null}
      {...props}
    >
      {label}
    </Badge>
  )

  // The message is the condition that explains the status, which for anything
  // other than Ready is the only thing worth reading.
  return message ? (
    <Tooltip label={message} maw={420}>
      {pill}
    </Tooltip>
  ) : (
    pill
  )
}

/**
 * Marks a database that already existed when its PostgresDB first reconciled.
 * Shown beside retention because it overrides it: an adopted database is
 * always retained.
 */
export function AdoptedPill({ adoptedAt }) {
  return (
    <Pill
      tone="Paused"
      variant="outline"
      glyph={false}
      label="adopted"
      message={`Already existed${adoptedAt ? ` (adopted ${adoptedAt})` : ''}: converged additively - its owner, PUBLIC's privileges and existing settings are kept - and never dropped, whatever retentionPolicy says.`}
    />
  )
}
