import { defaultVariantColorsResolver, parseThemeColor } from '@mantine/core'

/**
 * One vocabulary for Button, ActionIcon and Badge, as in Runway:
 *
 *   filled   the CTA: accent fill, text that flips to dark on the light fill
 *            the dark theme uses
 *   outline  accent ink and border, no fill
 *   default  a card-coloured control with a field border
 *   light    a selection tint with accent ink
 *   subtle   accent ink, tinted only on hover
 *
 * and, whatever the variant, `color="red"` is the quiet danger look: red words
 * on a pink wash. A loud red control cannot be built by accident.
 *
 * The resolver is required, not decorative: without it Mantine hard-codes white
 * text on `filled`, and `autoContrast` cannot work out contrast from `var()`.
 */
const BORDER_NONE = '1px solid transparent'

const DANGER = {
  background: 'var(--surface-danger-tint)',
  hover: 'var(--surface-danger-tint-hover)',
  color: 'var(--text-danger)',
  border: BORDER_NONE,
}

/** The pill tones that are not the accent: each a wash, ink and edge. */
const TONES = {
  yellow: {
    background: 'var(--surface-warning-tint)',
    hover: 'var(--surface-warning-tint)',
    color: 'var(--text-body)',
    border: '1px solid var(--state-warning)',
  },
  gold: {
    background: 'var(--surface-ceremony)',
    hover: 'var(--surface-ceremony)',
    color: 'var(--text-ceremony)',
    border: '1px solid var(--border-ceremony)',
  },
}

const ACCENT = {
  filled: {
    background: 'var(--cta-fill)',
    hover: 'var(--cta-fill-hover)',
    color: 'var(--cta-fill-text)',
    border: '1px solid var(--cta-fill)',
  },
  outline: {
    background: 'transparent',
    hover: 'var(--cta-outline-hover)',
    color: 'var(--cta-outline)',
    border: '1px solid var(--cta-outline)',
  },
  light: {
    background: 'var(--surface-selected)',
    hover: 'var(--surface-selected-hover)',
    color: 'var(--text-accent)',
    border: BORDER_NONE,
  },
  subtle: {
    background: 'transparent',
    hover: 'var(--surface-selected)',
    color: 'var(--text-accent)',
    border: BORDER_NONE,
  },
}

/** Neutral: secondary ink, washes from the paper ramp. */
const GRAY = {
  filled: {
    background: 'var(--surface-well)',
    hover: 'var(--surface-well)',
    color: 'var(--text-body)',
    border: '1px solid var(--border-hairline)',
  },
  outline: {
    background: 'transparent',
    hover: 'var(--surface-quiet)',
    color: 'var(--text-secondary)',
    border: '1px solid var(--border-field)',
  },
  light: {
    background: 'var(--surface-quiet)',
    hover: 'var(--surface-well)',
    color: 'var(--text-secondary)',
    border: '1px solid var(--border-hairline)',
  },
  subtle: {
    background: 'transparent',
    hover: 'var(--surface-quiet)',
    color: 'var(--text-secondary)',
    border: BORDER_NONE,
  },
}

const DEFAULT = {
  background: 'var(--surface-card)',
  hover: 'var(--surface-default-hover)',
  color: 'var(--text-body)',
  border: '1px solid var(--border-field)',
}

/** Variants that carry no colour of their own and keep Mantine's behaviour. */
const PASSTHROUGH = new Set(['none', 'transparent', 'gradient', 'white'])

export function variantColorResolver(input) {
  const { variant, theme } = input
  const name = input.color || theme.primaryColor

  if (PASSTHROUGH.has(variant)) return defaultVariantColorsResolver(input)
  if (variant === 'default') return DEFAULT

  const parsed = parseThemeColor({ color: name, theme })
  if (!parsed.isThemeColor) return defaultVariantColorsResolver(input)
  if (parsed.color === 'red') return DANGER
  if (TONES[parsed.color]) return TONES[parsed.color]
  if (parsed.color === 'gray' || parsed.color === 'dark') return GRAY[variant] || GRAY.light
  if (parsed.color === theme.primaryColor && ACCENT[variant]) return ACCENT[variant]

  return defaultVariantColorsResolver(input)
}
