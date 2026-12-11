import { Container } from '@mantine/core'

import classes from './Page.module.css'

/**
 * The one page-width wrapper, Runway's PageContainer: 1440px wide, gutters of
 * 16px on a phone, 24px from `sm` and 40px from `lg`.
 */
export function Page({ children, ...props }) {
  return (
    <Container size="xl" className={classes.root} {...props}>
      {children}
    </Container>
  )
}
