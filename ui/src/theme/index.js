import { createTheme } from '@mantine/core'

import { breakpoints } from './breakpoints'
import { colors } from './colors'
import { components } from './components'
import controls from './Controls.module.css'
import { variantColorResolver } from './variants'

export { cssVariablesResolver } from './cssVariables'

/**
 * The dashboard's Mantine theme: the SmartyGrants DevOps design system, set up
 * exactly as Runway sets it up. It does not restate the design system: every
 * value points at a token in ./tokens with `var(--…)`, so the tokens stay the
 * single source of truth and dark mode flips in one place (tokens/dark.css).
 * No colour is written in this directory outside ./tokens.
 */
export const theme = createTheme({
  fontFamily: 'var(--font-sans)',
  fontFamilyMonospace: 'var(--font-mono)',

  /* --text-0 … --text-5: 11, 13, 14, 16, 19, 24px. */
  fontSizes: {
    xxs: 'var(--text-0)',
    xs: 'var(--text-1)',
    sm: 'var(--text-2)',
    md: 'var(--text-3)',
    lg: 'var(--text-4)',
    xl: 'var(--text-5)',
  },
  lineHeights: {
    xs: 'var(--leading-compact)',
    sm: '1.4',
    md: 'var(--leading-normal)',
    lg: 'var(--leading-normal)',
    xl: 'var(--leading-loose)',
  },
  fontWeights: {
    regular: 'var(--weight-regular)',
    medium: 'var(--weight-medium)',
    bold: 'var(--weight-bold)',
  },
  headings: {
    fontFamily: 'var(--font-sans)',
    fontWeight: 'var(--weight-semibold)',
    textWrap: 'pretty',
    sizes: {
      h1: { fontSize: 'var(--text-5)', lineHeight: '1.5' },
      h2: { fontSize: 'var(--text-5)', lineHeight: '1.5', fontWeight: 'var(--weight-regular)' },
      h3: { fontSize: 'var(--text-4)', lineHeight: '1.4' },
      h4: { fontSize: 'var(--text-3)', lineHeight: '1.3' },
      h5: { fontSize: 'var(--text-2)', lineHeight: '1.4' },
      h6: { fontSize: 'var(--text-1)', lineHeight: '1.4' },
    },
  },

  /* 12px has no token; it is Panel's small padding. */
  spacing: {
    xxs: 'var(--space-1)',
    xs: 'var(--space-2)',
    sm: '12px',
    md: 'var(--space-3)',
    lg: 'var(--space-4)',
    xl: 'var(--space-5)',
    xxl: 'var(--space-6)',
  },

  radius: {
    xs: 'var(--radius-check)',
    sm: 'var(--radius-field)',
    md: 'var(--radius-control)',
    lg: 'var(--radius-card)',
    xl: 'var(--radius-pill)',
  },
  defaultRadius: 'md',

  shadows: {
    xs: 'var(--shadow-tile)',
    sm: 'var(--shadow-segment)',
    md: 'var(--shadow-card)',
    lg: 'var(--shadow-chip)',
    xl: 'var(--shadow-modal)',
  },

  breakpoints,

  white: 'var(--white)',
  black: 'var(--black)',
  colors,
  primaryColor: 'accent',
  /* One index for both schemes: the token behind it does the flipping. */
  primaryShade: 6,
  variantColorResolver,
  /* Contrast cannot be computed from var() colours; the tokens carry it. */
  autoContrast: false,

  cursorType: 'pointer',
  respectReducedMotion: true,
  activeClassName: controls.active,
  focusClassName: controls.focus,

  components,
})
