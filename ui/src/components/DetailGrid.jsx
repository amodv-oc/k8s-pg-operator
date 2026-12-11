import { Table, Text } from '@mantine/core'

import classes from './DetailGrid.module.css'

const isEmpty = (value) =>
  value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)

const CLASS_NAMES = { table: classes.table, tr: classes.tr, th: classes.th, td: classes.td }

/**
 * Label/value rows for the detail pages, drawn as Runway's DetailTable: a
 * vertical table, so each label is a row header for its value. `mono` sets a
 * value in the monospace face, for an identifier read back off a server.
 *
 * Entries with no value are dropped rather than shown as blanks: the kinds
 * populate different subsets of their status depending on how far
 * reconciliation got, and empty rows would bury the fields that are set.
 */
export function DetailGrid({ items }) {
  const present = items.filter((item) => !isEmpty(item.value))
  if (!present.length) {
    return (
      <Text c="dimmed" fz="sm">
        Nothing reported yet.
      </Text>
    )
  }
  return (
    <Table
      variant="vertical"
      withRowBorders={false}
      verticalSpacing="xs"
      horizontalSpacing={0}
      classNames={CLASS_NAMES}
    >
      <Table.Tbody>
        {present.map((item) => (
          <Table.Tr key={item.label}>
            <Table.Th scope="row">{item.label}</Table.Th>
            <Table.Td mod={{ mono: Boolean(item.mono) }}>{item.value}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  )
}
