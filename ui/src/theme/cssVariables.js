/**
 * Points Mantine's semantic variables at the design system's tokens.
 *
 * The tokens already flip per scheme (tokens/dark.css), so the same map serves
 * light and dark. It has to be returned under `light` and `dark` rather than
 * `variables`: Mantine's defaults for these live in scheme-specific selectors,
 * and those would out-rank a plain `:root` declaration.
 */

/** The semantic set Mantine derives for every theme colour. */
function colorRoles(name, roles) {
  return Object.fromEntries(
    Object.entries(roles).map(([role, token]) => [`--mantine-color-${name}-${role}`, `var(${token})`]),
  )
}

const shared = {
  '--mantine-color-body': 'var(--surface-page)',
  '--mantine-color-text': 'var(--text-body)',
  '--mantine-color-bright': 'var(--text-body)',
  '--mantine-color-dimmed': 'var(--text-secondary)',
  '--mantine-color-placeholder': 'var(--text-secondary)',
  '--mantine-color-anchor': 'var(--link-color)',
  '--mantine-color-error': 'var(--state-danger)',
  '--mantine-color-success': 'var(--state-ok)',

  '--mantine-color-default': 'var(--surface-card)',
  '--mantine-color-default-hover': 'var(--surface-default-hover)',
  '--mantine-color-default-color': 'var(--text-body)',
  '--mantine-color-default-border': 'var(--border-field)',

  '--mantine-color-disabled': 'var(--surface-quiet)',
  '--mantine-color-disabled-color': 'var(--text-secondary)',
  '--mantine-color-disabled-border': 'var(--border-hairline)',

  '--mantine-primary-color-filled': 'var(--cta-fill)',
  '--mantine-primary-color-filled-hover': 'var(--cta-fill-hover)',
  '--mantine-primary-color-light': 'var(--surface-selected)',
  '--mantine-primary-color-light-hover': 'var(--surface-selected-hover)',
  '--mantine-primary-color-light-color': 'var(--text-accent)',
  '--mantine-primary-color-contrast': 'var(--cta-fill-text)',

  ...colorRoles('accent', {
    filled: '--cta-fill',
    'filled-hover': '--cta-fill-hover',
    light: '--surface-selected',
    'light-hover': '--surface-selected-hover',
    'light-color': '--text-accent',
    text: '--text-accent',
    outline: '--cta-outline',
    'outline-hover': '--cta-outline-hover',
    contrast: '--cta-fill-text',
  }),
  ...colorRoles('red', {
    filled: '--state-danger',
    'filled-hover': '--state-danger',
    light: '--surface-danger-tint',
    'light-hover': '--surface-danger-tint-hover',
    'light-color': '--text-danger',
    text: '--text-danger',
    outline: '--text-danger',
    'outline-hover': '--surface-danger-tint',
    contrast: '--ink-invert',
  }),
  /* Yellow fails as ink, so its text roles are body ink. */
  ...colorRoles('yellow', {
    filled: '--state-warning',
    'filled-hover': '--state-warning',
    light: '--surface-warning-tint',
    'light-hover': '--surface-warning-tint',
    'light-color': '--text-body',
    text: '--text-body',
    outline: '--state-warning',
    'outline-hover': '--surface-warning-tint',
    contrast: '--ink-on-bright',
  }),
  /* Gold on its own wash reads at 2.2:1, so ceremony text is slate green. */
  ...colorRoles('gold', {
    filled: '--state-promoted',
    'filled-hover': '--state-promoted',
    light: '--surface-ceremony',
    'light-hover': '--surface-ceremony',
    'light-color': '--text-ceremony',
    text: '--text-ceremony',
    outline: '--border-ceremony',
    'outline-hover': '--surface-ceremony',
    contrast: '--ink-on-bright',
  }),
  ...colorRoles('gray', {
    filled: '--surface-well',
    'filled-hover': '--surface-well',
    light: '--surface-quiet',
    'light-hover': '--surface-well',
    'light-color': '--text-secondary',
    text: '--text-secondary',
    outline: '--border-field',
    'outline-hover': '--surface-quiet',
    contrast: '--text-body',
  }),
}

export function cssVariablesResolver() {
  return {
    variables: {},
    light: shared,
    dark: shared,
  }
}
