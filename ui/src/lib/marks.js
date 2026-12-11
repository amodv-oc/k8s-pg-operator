import {
  ArrowsClockwiseIcon,
  CheckCircleIcon,
  GitDiffIcon,
  PauseCircleIcon,
  PlugsIcon,
  QuestionIcon,
  WarningIcon,
  XCircleIcon,
} from '@phosphor-icons/react'

/**
 * How each of the operator's tones is drawn, in the design system's terms.
 *
 * `color` is a theme colour the variant resolver turns into one of the
 * StatusPill tones (accent = ok, red = danger, yellow = warning, gold =
 * ceremony, gray = neutral). Status is never colour alone: every state that
 * is not quietly healthy also carries a glyph, as Runway's marks do, so three
 * phases can share the warning wash and still read differently.
 *
 * Gold is ceremony, never a status: the cluster the console points at and
 * OWNER access, and nothing else. Drift is a warning with its own glyph.
 */
export const MARKS = {
  Ready: { color: 'accent', icon: CheckCircleIcon, weight: 'fill' },
  Pending: { color: 'gray', icon: ArrowsClockwiseIcon, weight: 'bold' },
  Paused: { color: 'gray', icon: PauseCircleIcon, weight: 'regular' },
  Unknown: { color: 'gray', icon: QuestionIcon, weight: 'bold' },
  Drifted: { color: 'yellow', icon: GitDiffIcon, weight: 'bold' },
  Degraded: { color: 'yellow', icon: WarningIcon, weight: 'fill' },
  Unreachable: { color: 'yellow', icon: PlugsIcon, weight: 'bold' },
  Failed: { color: 'red', icon: XCircleIcon, weight: 'fill' },

  Gold: { color: 'gold' },
  OWNER: { color: 'gold' },
  RW: { color: 'accent' },
  RO: { color: 'gray' },
}

export function mark(tone) {
  return MARKS[tone] ?? MARKS.Unknown
}

/** The ink a tone's glyph takes when it stands alone, outside a pill. */
export const INK = {
  accent: 'var(--text-accent-soft)',
  gray: 'var(--text-secondary)',
  yellow: 'var(--text-body)',
  red: 'var(--text-danger)',
  gold: 'var(--text-promoted)',
}
