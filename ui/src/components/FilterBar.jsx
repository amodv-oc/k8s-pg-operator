import { Button, Group, Select, Text, TextInput } from '@mantine/core'
import { FunnelSimpleXIcon, MagnifyingGlassIcon } from '@phosphor-icons/react'

/**
 * A list's filter strip: fields with their caps labels above, 42px tall, and
 * a quiet button that clears them.
 *
 * `summary` is the row count, pushed to the far end: a filtered table has to
 * say how much it is hiding, or a narrow filter reads as an empty cluster.
 */
export function FilterBar({ fields, filters, summary }) {
  return (
    <Group gap="sm" align="flex-end" wrap="wrap" style={{ flex: 1 }}>
      {fields.map((field) =>
        field.type === 'select' ? (
          <Select
            key={field.name}
            label={field.label}
            placeholder={field.placeholder ?? 'Any'}
            data={field.options}
            value={filters.values[field.name] || null}
            onChange={(value) => filters.set(field.name, value ?? '')}
            clearable
            w={field.width ?? 170}
          />
        ) : (
          <TextInput
            key={field.name}
            label={field.label}
            placeholder={field.placeholder ?? 'Any'}
            leftSection={<MagnifyingGlassIcon size={16} />}
            value={filters.values[field.name]}
            onChange={(event) => filters.set(field.name, event.currentTarget.value)}
            w={field.width ?? 170}
          />
        ),
      )}
      <Button
        variant="default"
        h={42}
        leftSection={<FunnelSimpleXIcon size={16} />}
        onClick={filters.clear}
        disabled={!filters.active}
      >
        Clear filters
      </Button>
      {summary && (
        <Text fz="sm" c="dimmed" className="pgop-numeric" ml="auto" pb={10}>
          {summary}
        </Text>
      )}
    </Group>
  )
}
