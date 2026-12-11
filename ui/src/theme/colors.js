/**
 * Mantine wants every colour as a ten-step tuple. The design system has no
 * ramps, it has roles, so each step here is a `var()` reference to the role
 * Mantine uses that index for. Because the roles flip in tokens/dark.css,
 * every step flips with the scheme too, and one primaryShade serves both.
 *
 * Every entry must start with `var(`: that prefix is what makes Mantine's
 * colour helpers (darken, alpha, isLightColor) fall back to color-mix() rather
 * than trying to parse a hex value that is not there.
 */

/** The primary. Index 6 is the filled CTA, 7 its hover, 9 accent text. */
const accent = [
  'var(--surface-selected)',
  'var(--surface-selected)',
  'var(--surface-selected-hover)',
  'var(--surface-selected-hover)',
  'var(--text-accent)',
  'var(--cta-fill)',
  'var(--cta-fill)',
  'var(--cta-fill-hover)',
  'var(--text-accent)',
  'var(--text-accent)',
]

const red = [
  'var(--surface-danger-tint)',
  'var(--surface-danger-tint)',
  'var(--surface-danger-tint-hover)',
  'var(--surface-danger-tint-hover)',
  'var(--text-danger)',
  'var(--state-danger)',
  'var(--state-danger)',
  'var(--state-danger)',
  'var(--state-danger)',
  'var(--text-danger)',
]

const yellow = [
  'var(--surface-warning-tint)',
  'var(--surface-warning-tint)',
  'var(--surface-warning-tint)',
  'var(--state-warning)',
  'var(--state-warning)',
  'var(--state-warning)',
  'var(--state-warning)',
  'var(--state-warning)',
  'var(--state-warning)',
  'var(--text-body)',
]

/** Ceremony only: the cluster the console is pointed at, and OWNER access. */
const gold = [
  'var(--surface-ceremony)',
  'var(--surface-ceremony)',
  'var(--surface-ceremony)',
  'var(--border-ceremony)',
  'var(--border-ceremony)',
  'var(--state-promoted)',
  'var(--state-promoted)',
  'var(--state-promoted)',
  'var(--text-ceremony)',
  'var(--text-ceremony)',
]

/**
 * Mantine's light-scheme neutrals, by the role it gives each index: 0-2 are
 * hover and inset washes, 3-5 lines, 6-7 secondary text, 8-9 body text.
 */
const gray = [
  'var(--surface-page)',
  'var(--surface-quiet)',
  'var(--surface-well)',
  'var(--border-hairline)',
  'var(--border-field)',
  'var(--border-strong)',
  'var(--text-secondary)',
  'var(--text-secondary)',
  'var(--text-body)',
  'var(--text-body)',
]

/**
 * Mantine's dark-scheme neutrals run the other way: 0-1 text, 2-3 secondary
 * text, 4 lines, 5-6 raised washes, 7 the panel, 8-9 the canvas beneath it.
 */
const dark = [
  'var(--text-body)',
  'var(--text-body)',
  'var(--text-secondary)',
  'var(--text-secondary)',
  'var(--border-field)',
  'var(--surface-well)',
  'var(--surface-inset)',
  'var(--surface-card)',
  'var(--surface-page)',
  'var(--surface-page)',
]

export const colors = { accent, red, yellow, gold, gray, dark }
