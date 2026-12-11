import { Text } from '@mantine/core'

import { useHealth } from '../lib/queries'
import { DetailGrid } from './DetailGrid'
import { Pill } from './Pill'

/**
 * The same `/readyz` answer the header pill summarises, opened out on the
 * overview: the figures beside it are only as trustworthy as the connection
 * they were read over, so the two belong in the same glance.
 */
export function HealthRows() {
  const { data } = useHealth()

  if (!data) {
    return (
      <Text c="dimmed" fz="sm">
        Checking…
      </Text>
    )
  }

  return (
    <>
      <DetailGrid
        items={[
          {
            label: 'Kubernetes API',
            value: (
              <Pill
                tone={data.kubernetes ? 'Ready' : 'Failed'}
                label={data.kubernetes ? 'reachable' : 'unreachable'}
              />
            ),
          },
          ...Object.entries(data.crds ?? {}).map(([plural, installed]) => ({
            label: plural,
            value: <Pill tone={installed ? 'Ready' : 'Failed'} label={installed ? 'installed' : 'missing'} />,
          })),
        ]}
      />
      {data.detail && (
        <Text fz="xs" mt="sm" c="dimmed" className="pgop-wrap">
          {data.detail}
        </Text>
      )}
    </>
  )
}
