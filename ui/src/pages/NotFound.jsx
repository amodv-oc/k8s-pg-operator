import { Button } from '@mantine/core'
import { QuestionIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'

import { NoRows } from '../components/NoRows'
import { Page } from '../components/Page'

export function NotFound() {
  return (
    <Page>
      <NoRows
        mt="xl"
        icon={<QuestionIcon size={18} weight="bold" />}
        title="No such page"
        description="The dashboard has an overview, and a list and detail view for each kind."
      >
        <Button component={Link} to="/" mt="xs">
          Back to the overview
        </Button>
      </NoRows>
    </Page>
  )
}
