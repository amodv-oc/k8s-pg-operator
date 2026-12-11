import { Group, Popover, Stack, Text, UnstyledButton } from '@mantine/core'

import { useHealth } from '../lib/queries'
import { Pill } from './Pill'

/** The tone a readyz answer reads in: healthy, degraded, or not yet known. */
function healthTone(data) {
  if (!data) return 'Unknown'
  return data.status === 'ok' ? 'Ready' : 'Failed'
}

/**
 * `/readyz`, which is ready only when the Kubernetes API answers *and* every
 * CRD is installed. A missing CRD is reported separately from an unreachable
 * cluster because the fix is completely different.
 */
export function HealthIndicator() {
  const { data } = useHealth()
  const ok = data?.status === 'ok'
  const label = data ? (ok ? 'healthy' : 'degraded') : 'checking'

  return (
    <Popover width={340} position="bottom-end">
      <Popover.Target>
        <UnstyledButton aria-label={`State API ${label}: show details`}>
          <Pill tone={healthTone(data)} label={`API ${label}`} />
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="xs">
          <Group justify="space-between">
            <Text fz="sm">Kubernetes API</Text>
            <Pill
              tone={data?.kubernetes ? 'Ready' : 'Failed'}
              label={data?.kubernetes ? 'reachable' : 'unreachable'}
            />
          </Group>
          {Object.entries(data?.crds ?? {}).map(([plural, installed]) => (
            <Group key={plural} justify="space-between">
              <Text fz="sm" ff="monospace">
                {plural}
              </Text>
              <Pill tone={installed ? 'Ready' : 'Failed'} label={installed ? 'installed' : 'missing'} />
            </Group>
          ))}
          {data?.detail && (
            <Text fz="xs" c="dimmed" className="pgop-wrap">
              {data.detail}
            </Text>
          )}
        </Stack>
      </Popover.Dropdown>
    </Popover>
  )
}
