import { Title } from '@mantine/core'

import { BackLink } from './BackLink'
import classes from './PageHeader.module.css'

/**
 * A page's title, as Runway sets one: 24px semibold in the heading green, an
 * optional pill beside it, and a line of secondary copy under it. A detail
 * page names the list it came from in `back`, which becomes the link above,
 * and a namespaced resource is titled `namespace / name`, the namespace quiet.
 */
export function PageHeader({ title, namespace, subtitle, back, actions, badge }) {
  return (
    <header className={classes.root}>
      {back && <BackLink to={back.to} label={`Back to ${back.label.toLowerCase()}`} />}
      <div className={classes.row}>
        <div>
          <Title order={1} className={classes.title}>
            <span>
              {namespace && <span className={classes.namespace}>{namespace} / </span>}
              {title}
            </span>
            {badge}
          </Title>
          {subtitle && <p className={classes.subtitle}>{subtitle}</p>}
        </div>
        {actions && <div className={classes.actions}>{actions}</div>}
      </div>
    </header>
  )
}
