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
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { apiKeySchema, type ApiKey } from '@/features/keys/types'
import { api } from '@/lib/api'
import { formatQuota } from '@/lib/format'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { OverviewDashboard } from '../overview-dashboard'

let client: QueryClient
let keys: ApiKey[]
let profile: string
let keyError: boolean
let usageError: boolean
const appKey = apiKeySchema.parse({
  id: 1,
  name: 'My app key',
  key: 'masked-key-never-reveal',
  status: 1,
  remain_quota: 0,
  used_quota: 0,
  unlimited_quota: true,
  expired_time: -1,
  created_time: 1,
  accessed_time: 1,
  model_limits_enabled: false,
})

beforeEach(() => {
  localStorage.clear()
  profile = 'ru'
  keys = [appKey]
  keyError = false
  usageError = false
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
  useAuthStore.getState().auth.setUser({
    id: 1,
    username: 'ru-user',
    role: 1,
    quota: 5000000,
    used_quota: 1000000,
    request_count: 5,
  })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.spyOn(api, 'post').mockRejectedValue(
    new Error('Dashboard must not create keys or payments')
  )
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    switch (url) {
      case '/api/token/?p=1&size=10':
        if (keyError) throw new Error('Key lookup unavailable')
        return { data: { success: true, data: { items: keys } } }
      case '/api/status':
        return {
          data: {
            data: {
              site_profile: profile,
              quota_display_type: 'USD',
              quota_per_unit: 500000,
              api_info_enabled: false,
              announcements_enabled: false,
              faq_enabled: false,
              uptime_kuma_enabled: false,
            },
          },
        }
      case '/api/user/models':
        return { data: { success: true, data: ['gpt-6-astra'] } }
      case '/api/data/self':
        if (usageError) throw new Error('Usage lookup unavailable')
        return {
          data: {
            success: true,
            data: [
              { created_at: 1, quota: 150000, count: 1 },
              { created_at: 2, quota: 100000, count: 1 },
            ],
          },
        }
      default:
        throw new Error(`Unexpected dashboard request: ${url}`)
    }
  })
})

afterEach(() => {
  cleanup()
  client.clear()
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
  localStorage.clear()
})

async function renderOverview() {
  const router = createRouter({
    routeTree: createRootRoute({ component: OverviewDashboard }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

it('shows key creation as the next step for a RU user without a key and does not create one on page load', async () => {
  keys = []
  await renderOverview()
  const account = await screen.findByRole('region', {
    name: 'Personal account',
  })
  expect(
    await within(account).findByRole('heading', { name: 'Create API Key' })
  ).toBeVisible()
  expect(
    within(account).getByRole('button', { name: 'Create API Key' })
  ).toHaveAttribute('href', '/keys')
  expect(api.post).not.toHaveBeenCalled()
  expect(
    screen.queryByRole('button', { name: 'Hide setup guide' })
  ).not.toBeInTheDocument()
})

it('asks an existing RU user with an exhausted wallet to add funds despite past spending', async () => {
  useAuthStore.getState().auth.setUser({
    id: 1,
    username: 'ru-user',
    role: 1,
    quota: 0,
    used_quota: 500000,
    request_count: 1,
  })
  await renderOverview()
  const account = await screen.findByRole('region', {
    name: 'Personal account',
  })
  expect(
    await within(account).findByRole('heading', { name: 'Add credits' })
  ).toBeVisible()
  expect(within(account).getByText('My app key')).toBeVisible()
})

it('keeps daily spend, key management and client connection visible for a ready RU user without exposing a secret', async () => {
  await renderOverview()
  const account = await screen.findByRole('region', {
    name: 'Personal account',
  })
  expect(
    await within(account).findByRole('heading', {
      name: 'Continue using your API',
    })
  ).toBeVisible()
  expect(await within(account).findByText(formatQuota(250000))).toBeVisible()
  expect(within(account).getByText(formatQuota(5000000))).toBeVisible()
  const actions = within(account).getByRole('navigation', {
    name: 'Account actions',
  })
  expect(
    within(actions).getByRole('button', { name: 'API Keys' })
  ).toHaveAttribute('href', '/keys')
  expect(
    within(actions).getByRole('button', { name: 'Connection guide' })
  ).toHaveAttribute('href', '/docs/')
  expect(
    within(actions).getByRole('button', { name: 'Usage Logs' })
  ).toHaveAttribute('href', '/usage-logs')
  expect(
    within(account).getByRole('button', { name: 'Copy API address' })
  ).toBeVisible()
  expect(screen.queryByText(/masked-key-never-reveal/)).not.toBeInTheDocument()
  expect(api.post).not.toHaveBeenCalled()
})

it('directs a funded RU user with a key and no prior requests to the client connection guide', async () => {
  useAuthStore.getState().auth.setUser({
    id: 1,
    username: 'new-ru-user',
    role: 1,
    quota: 500000,
    request_count: 0,
  })
  await renderOverview()
  const account = await screen.findByRole('region', {
    name: 'Personal account',
  })
  expect(
    await within(account).findByRole('heading', { name: 'Connect your client' })
  ).toBeVisible()
})

it('stacks the next step above a wrapping full-width action on mobile and restores a row on larger screens', async () => {
  await renderOverview()
  const account = await screen.findByRole('region', {
    name: 'Personal account',
  })
  const nextHeading = await within(account).findByRole('heading', {
    name: 'Continue using your API',
  })
  const nextStep = nextHeading.parentElement?.parentElement
  expect(nextStep).toHaveClass('flex-col', 'sm:flex-row')
  const action = within(nextStep as HTMLElement).getByRole('button', {
    name: 'Connection guide',
  })
  expect(action).toHaveClass('w-full', 'sm:w-auto', 'whitespace-normal')
})

it.each([
  ['disabled', { status: 2 }],
  ['expired', { expired_time: 1 }],
  ['exhausted', { unlimited_quota: false, remain_quota: 0 }],
])('does not show a %s key as ready for calls', async (_name, override) => {
  keys = [{ ...appKey, ...override }]
  await renderOverview()
  const account = await screen.findByRole('region', {
    name: 'Personal account',
  })
  expect(
    await within(account).findByRole('heading', { name: 'Create API Key' })
  ).toBeVisible()
  expect(within(account).queryByText('My app key')).not.toBeInTheDocument()
})

it('preserves detailed statistics behind an accessible disclosure for a RU user', async () => {
  const user = userEvent.setup()
  await renderOverview()
  await screen.findByRole('region', { name: 'Personal account' })
  const toggle = screen.getByRole('button', { name: 'Usage at a glance' })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await user.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  expect(
    await screen.findByRole('heading', { name: 'Usage at a glance' })
  ).toBeVisible()
})

it('offers a retry when key lookup fails instead of treating an existing account as empty', async () => {
  keyError = true
  const user = userEvent.setup()
  await renderOverview()
  const account = await screen.findByRole('region', {
    name: 'Personal account',
  })
  expect(
    await within(account).findByRole('heading', {
      name: 'API key status unavailable',
    })
  ).toBeVisible()
  keyError = false
  await user.click(
    within(account).getByRole('button', { name: 'Retry API keys' })
  )
  expect(await within(account).findByText('My app key')).toBeVisible()
})

it('keeps unavailable daily statistics distinct from zero spending and allows recovery', async () => {
  usageError = true
  const user = userEvent.setup()
  await renderOverview()
  const account = await screen.findByRole('region', {
    name: 'Personal account',
  })
  await within(account).findByRole('button', { name: 'Retry usage statistics' })
  expect(within(account).getByText('—')).toBeVisible()
  usageError = false
  await user.click(
    within(account).getByRole('button', { name: 'Retry usage statistics' })
  )
  expect(await within(account).findByText(formatQuota(250000))).toBeVisible()
})

it.each(['', 'ru-admin'])(
  'preserves the existing overview for profile %s',
  async (site) => {
    profile = site === 'ru-admin' ? 'ru' : ''
    if (site === 'ru-admin') {
      useAuthStore.getState().auth.setUser({
        id: 1,
        username: 'admin',
        role: 10,
        quota: 500000,
        used_quota: 1,
        request_count: 1,
      })
    }
    await renderOverview()
    expect(
      await screen.findByRole('heading', { name: 'Usage at a glance' })
    ).toBeVisible()
    expect(
      screen.queryByRole('region', { name: 'Personal account' })
    ).not.toBeInTheDocument()
  }
)
