import { Group, Paper, Text, UnstyledButton } from '@mantine/core'
import { useNavigate } from 'react-router-dom'

import { COUNTS, phaseTone } from '../lib/phase'
import { Pill } from './Pill'
import classes from './PhaseSummaryCard.module.css'

/**
 * A kind's phase breakdown. Every non-zero phase is a link into the matching
 * filtered list, because "3 Drifted" is only useful if you can see which three.
 */
export function PhaseSummaryCard({ title, icon: Icon, counts, to }) {
  const navigate = useNavigate()
  const shown = COUNTS.filter(({ key }) => counts?.[key] > 0)

  return (
    <Paper
      className={classes.tile}
      onClick={() => navigate(to)}
      role="link"
      tabIndex={0}
      onKeyDown={(event) => event.key === 'Enter' && navigate(to)}
    >
      <div className={classes.head}>
        <span className={classes.title}>
          <span className={classes.icon} aria-hidden="true">
            <Icon size={16} weight="bold" />
          </span>
          {title}
        </span>
        <span className={classes.total}>{counts?.total ?? 0}</span>
      </div>

      <Group gap={6}>
        {shown.length ? (
          shown.map(({ key, label, phase }) => (
            <UnstyledButton
              key={key}
              title={`Show only ${label.toLowerCase()} ${title.toLowerCase()}`}
              onClick={(event) => {
                event.stopPropagation()
                navigate(`${to}?phase=${phase}`)
              }}
            >
              <Pill
                tone={phaseTone(phase)}
                label={
                  <>
                    <span className={classes.count}>{counts[key]}</span> {label}
                  </>
                }
              />
            </UnstyledButton>
          ))
        ) : (
          <Text fz="xs" c="dimmed">
            None registered
          </Text>
        )}
      </Group>
    </Paper>
  )
}
