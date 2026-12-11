import { Box, Paper, Title } from '@mantine/core'

import classes from './Panel.module.css'

/**
 * A titled surface: Runway's Panel and PanelHeader. A warm hairline and a soft
 * shadow, 20px of padding, the title in 16px semibold heading green with an
 * optional line of secondary copy under it, and anything in `actions` - a
 * filter bar, a pill - to its right.
 *
 * `bleed` drops the padding so a table can span the panel edge to edge, which
 * keeps a nine-column list readable: the header strip and the rows share one
 * set of column edges instead of being inset from the panel.
 */
export function Panel({ title, description, actions, bleed, icon: Icon, children, ...props }) {
  const hasHeader = Boolean(title || actions || description)

  return (
    <Paper component="section" p={bleed ? 0 : 20} className={classes.root} mod={{ bleed }} {...props}>
      {hasHeader && (
        <Box className={classes.header} mod={{ bleed }}>
          {(title || description) && (
            <div className={classes.heading}>
              {title && (
                <Title order={2} className={classes.title}>
                  {Icon && <Icon size={16} weight="bold" color="var(--text-accent)" />}
                  {title}
                </Title>
              )}
              {description && <p className={classes.description}>{description}</p>}
            </div>
          )}
          {actions}
        </Box>
      )}
      {children}
    </Paper>
  )
}
