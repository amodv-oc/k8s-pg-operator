import { ActionIcon, Tooltip } from '@mantine/core'
import { ArrowsClockwiseIcon } from '@phosphor-icons/react'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'

import classes from './RefreshButton.module.css'

/** Refresh now: refetches every query on the page. */
export function RefreshButton() {
  const queryClient = useQueryClient()
  const busy = useIsFetching() > 0

  return (
    <Tooltip label={busy ? 'Refreshing' : 'Refresh now'}>
      <ActionIcon
        aria-label="Refresh now"
        className={busy ? classes.busy : undefined}
        onClick={() => queryClient.invalidateQueries()}
      >
        <ArrowsClockwiseIcon size={16} weight="bold" />
      </ActionIcon>
    </Tooltip>
  )
}
