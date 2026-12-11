import { Anchor } from '@mantine/core'
import { ArrowLeftIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'

import classes from './BackLink.module.css'

/** The way back up, above a detail page's heading. */
export function BackLink({ to, label }) {
  return (
    <Anchor component={Link} to={to} underline="never" className={classes.link}>
      <ArrowLeftIcon size={14} weight="bold" />
      {label}
    </Anchor>
  )
}
