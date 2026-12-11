import { ActionIcon, Anchor, AppShell, Box, Burger, Group, NavLink, Stack, Switch, Text, Tooltip } from '@mantine/core'
import { useWindowEvent } from '@mantine/hooks'
import {
  ArrowsLeftRightIcon,
  BookOpenIcon,
  DatabaseIcon,
  GaugeIcon,
  HardDrivesIcon,
  UsersIcon,
} from '@phosphor-icons/react'
import { useId, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'

import { config } from '../lib/config'
import { useRefresh } from '../lib/refresh'
import classes from './AppLayout.module.css'
import { HealthIndicator } from './HealthIndicator'
import { PillNav } from './PillNav'
import { Pill } from './Pill'
import { RefreshButton } from './RefreshButton'
import { ThemeToggle } from './ThemeToggle'

const SECTIONS = [
  { to: '/', label: 'Overview', icon: GaugeIcon, match: (path) => path === '/' },
  { to: '/instances', label: 'Instances', icon: HardDrivesIcon },
  { to: '/databases', label: 'Databases', icon: DatabaseIcon },
  { to: '/users', label: 'Users', icon: UsersIcon },
  { to: '/replications', label: 'Replications', icon: ArrowsLeftRightIcon },
]

/** The header's height: --nav-height-xs. AppShell needs it as a number. */
const HEADER_HEIGHT = 64

/** The auto-refresh switch, and what it is doing, in one place. */
function LiveSwitch() {
  const { live, setLive, intervalMs } = useRefresh()
  const seconds = Math.round(intervalMs / 1000)
  return (
    <Tooltip label={live ? `Refetching every ${seconds}s` : 'Paused: the figures are as of the last refresh'}>
      <Switch
        checked={live}
        onChange={(event) => setLive(event.currentTarget.checked)}
        size="sm"
        label="Auto-refresh"
        labelPosition="left"
      />
    </Tooltip>
  )
}

/**
 * Which cluster this tab is pointed at - the one fact in the chrome worth the
 * ceremony gold - and how fresh the figures are.
 */
function ClusterLine() {
  const { live, intervalMs } = useRefresh()
  const cluster = config().clusterLabel
  return (
    <Group gap={12} wrap="wrap">
      {cluster && (
        <Group gap={8} wrap="nowrap">
          <Text size="xs" c="dimmed">
            Cluster
          </Text>
          <Pill tone="Gold" label={cluster} />
        </Group>
      )}
      <Text size="xs" c="dimmed">
        {live
          ? `The reconciler's status, polled every ${Math.round(intervalMs / 1000)}s`
          : 'Auto-refresh is paused'}
      </Text>
    </Group>
  )
}

function DocsLink() {
  return (
    <Tooltip label="OpenAPI docs">
      <ActionIcon component="a" href="/docs" target="_blank" rel="noopener noreferrer" aria-label="OpenAPI docs">
        <BookOpenIcon size={16} weight="bold" />
      </ActionIcon>
    </Tooltip>
  )
}

/**
 * The shell, as Runway draws it. From `sm` up: a sticky header with the
 * section pills, and the cluster strip under it. Below `sm` the links move
 * into a menu behind the burger. The switch is CSS only (`hiddenFrom`,
 * `visibleFrom` and media queries), so nothing re-renders on resize.
 */
export function AppLayout() {
  const location = useLocation()
  const path = location.pathname

  /*
   * The menu remembers the page it was opened on rather than a boolean, so
   * following any link (or going back) closes it without an effect.
   */
  const [menuOpenedOn, setMenuOpenedOn] = useState(null)
  const menuOpened = menuOpenedOn === path
  const burgerRef = useRef(null)
  const navbarId = useId()

  const toggleMenu = () => setMenuOpenedOn(menuOpened ? null : path)

  /* Escape closes the menu, unless it is closing something opened on top of it. */
  useWindowEvent('keydown', (event) => {
    if (
      event.key === 'Escape' &&
      menuOpened &&
      !event.target.closest?.('[role="menu"], [role="dialog"], [role="listbox"]')
    ) {
      setMenuOpenedOn(null)
      burgerRef.current?.focus()
    }
  })

  const links = SECTIONS.map((section) => ({
    ...section,
    active: section.match ? section.match(path) : path.startsWith(section.to),
  }))

  return (
    <AppShell
      header={{ height: HEADER_HEIGHT }}
      navbar={{ width: 300, breakpoint: 'sm', collapsed: { desktop: true, mobile: !menuOpened } }}
      padding={0}
      withBorder={false}
    >
      <AppShell.Header className={classes.header}>
        <Burger
          ref={burgerRef}
          hiddenFrom="sm"
          opened={menuOpened}
          onClick={toggleMenu}
          aria-label="Navigation menu"
          aria-expanded={menuOpened}
          aria-controls={navbarId}
        />
        <Anchor component={Link} to="/" underline="never" className={classes.wordmark}>
          PG-OPERATOR
        </Anchor>
        <PillNav visibleFrom="sm" label="Main" items={links} className={classes.headerNav} />
        <span className={classes.spacer} />
        <Box visibleFrom="sm">
          <HealthIndicator />
        </Box>
        <div className={classes.tools}>
          <RefreshButton />
          <DocsLink />
          <ThemeToggle />
        </div>
      </AppShell.Header>

      <AppShell.Navbar id={navbarId} className={classes.navbar} mod={{ open: menuOpened }}>
        <Stack component="nav" aria-label="Main" gap={2}>
          {links.map((link) => {
            const Icon = link.icon
            return (
              <NavLink
                key={link.to}
                component={Link}
                to={link.to}
                label={link.label}
                active={link.active}
                aria-current={link.active ? 'page' : undefined}
                className={classes.navLink}
                leftSection={<Icon size={20} weight={link.active ? 'fill' : 'regular'} />}
              />
            )
          })}
        </Stack>

        <div className={classes.menuFooter}>
          <ClusterLine />
          <HealthIndicator />
          <LiveSwitch />
        </div>
      </AppShell.Navbar>

      <AppShell.Main>
        <Box visibleFrom="sm" className={classes.strip}>
          <ClusterLine />
          <span className={classes.spacer} />
          <LiveSwitch />
        </Box>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  )
}
