/**
 * Breakpoints are the one token family that cannot be a CSS custom property:
 * `@media (max-width: var(--x))` is not valid CSS. They therefore live here,
 * once, and are read by both the Mantine theme and postcss.config.cjs, which
 * exposes them to CSS modules as `$mantine-breakpoint-xs` … `-xl`.
 *
 * Mantine's defaults, as in Runway.
 */
export const breakpoints = {
  xs: '36em',
  sm: '48em',
  md: '62em',
  lg: '75em',
  xl: '88em',
}
