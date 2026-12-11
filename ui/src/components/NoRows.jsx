import { Box } from '@mantine/core'
import { DatabaseIcon } from '@phosphor-icons/react'

import classes from './NoRows.module.css'

/**
 * What a list says when it has nothing in it: Runway's EmptyState. A round
 * icon, a short title, and a sentence on why or what to do next. `children`
 * go under the sentence, for an action.
 */
export function NoRows({ title, description, icon, children, ...props }) {
  return (
    <Box className={classes.root} {...props}>
      <span className={classes.icon} aria-hidden="true">
        {icon ?? <DatabaseIcon size={18} />}
      </span>
      {title && <p className={classes.title}>{title}</p>}
      {description && <div className={classes.body}>{description}</div>}
      {children}
    </Box>
  )
}
