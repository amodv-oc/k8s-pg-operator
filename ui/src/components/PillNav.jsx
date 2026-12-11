import { Box, UnstyledButton } from '@mantine/core'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'

import classes from './PillNav.module.css'

/**
 * Link-pill navigation, as in Runway's header. Every pill is a real link; the
 * current one carries `aria-current="page"` and a filled icon, so the
 * selection is not told by colour alone.
 *
 * When the pills do not fit they scroll sideways inside the trough, with the
 * current one brought into view.
 */
export function PillNav({ items, label, className, ...props }) {
  const troughRef = useRef(null)
  const activeTo = items.find((item) => item.active)?.to

  useEffect(() => {
    const trough = troughRef.current
    const active = trough?.querySelector('[aria-current="page"]')
    if (!trough || !active || trough.scrollWidth <= trough.clientWidth) return
    trough.scrollLeft = active.offsetLeft - (trough.clientWidth - active.offsetWidth) / 2
  }, [activeTo])

  return (
    <Box
      component="nav"
      aria-label={label}
      className={className ? `${classes.root} ${className}` : classes.root}
      {...props}
    >
      <div ref={troughRef} className={classes.trough}>
        {items.map((item) => {
          const Icon = item.icon
          return (
            <UnstyledButton
              key={item.to}
              component={Link}
              to={item.to}
              className={classes.pill}
              mod={{ active: item.active }}
              aria-current={item.active ? 'page' : undefined}
            >
              {Icon && <Icon size={16} weight={item.active ? 'fill' : 'regular'} />}
              {item.label}
            </UnstyledButton>
          )
        })}
      </div>
    </Box>
  )
}
