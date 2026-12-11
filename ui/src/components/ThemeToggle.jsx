import { ActionIcon, Tooltip, useMantineColorScheme } from '@mantine/core'
import { DesktopIcon, MoonIcon, SunIcon } from '@phosphor-icons/react'

const MODES = ['auto', 'light', 'dark']

const ICONS = { auto: DesktopIcon, light: SunIcon, dark: MoonIcon }

const SAYS = {
  auto: 'following your system',
  light: 'always light',
  dark: 'always dark',
}

/**
 * Cycles auto → light → dark, as Runway's does. "Auto" is a real third state
 * rather than a derived default: someone who has chosen light on a dark
 * machine means it. Stored by Mantine's own manager, under the key the boot
 * script in index.html reads.
 */
export function ThemeToggle() {
  const { colorScheme, setColorScheme } = useMantineColorScheme()
  const mode = MODES.includes(colorScheme) ? colorScheme : 'auto'
  const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length]
  const Icon = ICONS[mode]
  const label = `Theme: ${SAYS[mode]}. Switch to ${SAYS[next]}.`

  return (
    <Tooltip label={label}>
      <ActionIcon aria-label={label} onClick={() => setColorScheme(next)}>
        <Icon size={16} weight="bold" />
      </ActionIcon>
    </Tooltip>
  )
}
