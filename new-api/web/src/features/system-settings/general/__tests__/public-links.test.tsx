/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { SettingsPageProvider } from '../../components/settings-page-context'
import { SystemInfoSection } from '../system-info-section'

const clients: QueryClient[] = []
afterEach(() => {
  clients.forEach((client) => client.clear())
  clients.length = 0
})

function Fixture() {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  return (
    <>
      <div ref={setContainer} />
      <SettingsPageProvider actionsContainer={container}>
        <SystemInfoSection
          defaultValues={{
            SystemName: 'RU fixture',
            TaskPublicAddress: '',
            Logo: '',
            general_setting: { docs_link: '' },
            legal: {},
            ru_public_links: {
              telegram_channel_url: 'https://t.me/news',
              telegram_group_url: '',
              support_url: '',
              support_email: 'support@example.com',
            },
          }}
        />
      </SettingsPageProvider>
    </>
  )
}

async function renderSettings(profile = 'ru') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  clients.push(client)
  client.setQueryData(['status'], { site_profile: profile })
  const router = createRouter({
    routeTree: createRootRoute({ component: Fixture }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  await screen.findByRole('textbox', { name: 'System Name' })
  return client
}

it('clearing the RU channel saves an empty setting and invalidates shared public status', async () => {
  const user = userEvent.setup()
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  const client = await renderSettings()
  const invalidation = vi.spyOn(client, 'invalidateQueries')
  await user.clear(screen.getByRole('textbox', { name: 'Telegram channel' }))
  await user.click(screen.getByRole('button', { name: 'Save Changes' }))
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith('/api/option/', {
      key: 'ru_public_links.telegram_channel_url',
      value: '',
    })
  )
  expect(invalidation).toHaveBeenCalledWith({ queryKey: ['status'] })
})

it('an invalid Telegram hostname prevents the RU settings submission', async () => {
  const user = userEvent.setup()
  const put = vi.spyOn(api, 'put')
  await renderSettings()
  const input = screen.getByRole('textbox', { name: 'Community chat' })
  await user.type(input, 'https://other.example/group')
  await user.click(screen.getByRole('button', { name: 'Save Changes' }))
  await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'))
  expect(put).not.toHaveBeenCalled()
})

it('the main site settings keep the RU contact controls hidden', async () => {
  await renderSettings('')
  expect(
    screen.queryByRole('textbox', { name: 'Telegram channel' })
  ).not.toBeInTheDocument()
})
