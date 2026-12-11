import { Text } from '@mantine/core'

import classes from './SectionLabel.module.css'

/**
 * The quiet uppercase heading that names a block inside a panel. Uppercase is
 * reserved for exactly this, for field labels and for table headers.
 */
export function SectionLabel({ as = 'span', children, ...props }) {
  return (
    <Text component={as} className={classes.label} {...props}>
      {children}
    </Text>
  )
}
