import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Burger,
  Button,
  Code,
  Combobox,
  Container,
  Input,
  InputWrapper,
  Loader,
  NavLink,
  Paper,
  Popover,
  Select,
  Skeleton,
  Switch,
  Table,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core'

import choices from './Choices.module.css'
import controls from './Controls.module.css'
import display from './Display.module.css'
import inputs from './Inputs.module.css'
import shell from './Shell.module.css'
import surfaces from './Surfaces.module.css'

/**
 * Component defaults, as Runway sets them. Colours come from variants.js and
 * cssVariables.js; what lives here is metrics, default props, and the class
 * names that carry the rest of the look in the CSS modules beside this file.
 * Those modules are unlayered, so they win over Mantine's `@layer mantine`
 * without !important.
 *
 * Only the components the dashboard renders are listed: naming one here
 * imports it, and an unused import is bundled anyway. Runway's
 * resources/js/ds/theme/components.js has the rest (Modal, Drawer, Menu,
 * Checkbox, Tabs, …) and the CSS modules here already style them - copy the
 * entry across when a page first needs one.
 */

/** Every text-like field: 42px tall, 16px text (which also stops iOS zooming on focus). */
const FIELD_DEFAULTS = { defaultProps: { size: 'md', radius: 'sm' } }

export const components = {
  Button: Button.extend({
    defaultProps: { variant: 'filled', size: 'md' },
    classNames: { root: controls.button },
    vars: (theme, props) => ({
      root: {
        /* The small sizes set 14px text and the large 16px. */
        '--button-fz': props.size === 'xs' || props.size === 'sm' ? 'var(--text-2)' : 'var(--text-3)',
      },
    }),
  }),

  ActionIcon: ActionIcon.extend({
    defaultProps: { variant: 'subtle', color: 'gray', size: 'md' },
    classNames: { root: controls.actionIcon },
  }),

  Anchor: Anchor.extend({ defaultProps: { underline: 'hover' } }),

  Title: Title.extend({ classNames: { root: display.title } }),

  Code: Code.extend({ classNames: { root: display.code } }),

  Input: Input.extend({
    defaultProps: { size: 'md', radius: 'sm' },
    classNames: {
      wrapper: inputs.inputRoot,
      input: inputs.input,
      section: inputs.section,
    },
  }),

  InputWrapper: InputWrapper.extend({
    /* The hint sits under the field. */
    defaultProps: {
      size: 'md',
      inputWrapperOrder: ['label', 'input', 'description', 'error'],
    },
    classNames: {
      root: inputs.inputWrapperRoot,
      label: inputs.label,
      description: inputs.description,
      error: inputs.error,
    },
  }),

  TextInput: TextInput.extend(FIELD_DEFAULTS),
  Select: Select.extend(FIELD_DEFAULTS),

  Combobox: Combobox.extend({
    defaultProps: { shadow: 'lg', radius: 'md' },
    classNames: {
      dropdown: inputs.dropdown,
      option: inputs.option,
      empty: inputs.empty,
    },
  }),

  Switch: Switch.extend({
    classNames: { track: choices.switchTrack, label: choices.switchLabel },
  }),

  Badge: Badge.extend({
    defaultProps: { variant: 'light', radius: 'xl' },
    classNames: { root: display.badge, section: display.badgeSection },
  }),

  /* Paper has no padding of its own; Panel says what it wants. */
  Paper: Paper.extend({
    defaultProps: { radius: 'lg' },
    classNames: { root: surfaces.paper },
  }),

  Alert: Alert.extend({
    defaultProps: { radius: 'md' },
    classNames: {
      root: surfaces.alertRoot,
      title: surfaces.alertTitle,
      message: surfaces.alertMessage,
      icon: surfaces.alertIcon,
    },
  }),

  Popover: Popover.extend({
    defaultProps: { radius: 'md', shadow: 'lg' },
    classNames: { dropdown: surfaces.popoverDropdown },
  }),

  Tooltip: Tooltip.extend({
    defaultProps: { radius: 'sm', multiline: true, openDelay: 150 },
    classNames: { tooltip: surfaces.tooltip },
  }),

  Table: Table.extend({
    defaultProps: { verticalSpacing: 'sm', horizontalSpacing: 'lg' },
    classNames: { table: display.table, th: display.th },
  }),

  Loader: Loader.extend({ defaultProps: { type: 'oval' } }),

  Skeleton: Skeleton.extend({ classNames: { root: display.skeleton } }),

  /* ---- The shell (Shell.module.css) ---- */

  /* sm, md and xl are the --column-md/-lg/-xl widths. */
  Container: Container.extend({ classNames: { root: shell.container } }),

  NavLink: NavLink.extend({
    defaultProps: { variant: 'light' },
    classNames: {
      root: shell.navLink,
      label: shell.navLinkLabel,
      section: shell.navLinkSection,
    },
  }),

  Burger: Burger.extend({ classNames: { root: shell.burger } }),

}
