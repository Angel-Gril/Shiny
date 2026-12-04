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
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import type { TelegramRegistrationPending } from '../../lib/telegram-registration'
import { TelegramRegistration } from '../telegram-registration'

// Cloudflare is the external verification boundary; the registration form and
// the transport to our server are real. No live challenge or account is used.
vi.mock('@/components/turnstile', () => ({
  Turnstile: (props: { onVerify: (token: string) => void; action: string }) => (
    <button
      type='button'
      onClick={() => props.onVerify('cloudflare-fixture-token')}
    >
      Verify {props.action}
    </button>
  ),
}))

const pending: TelegramRegistrationPending = {
  registration_id: 'fixture-ceremony',
  action: 'telegram_registration',
  display_name: 'Telegram User',
  expires_at: Math.floor(Date.now() / 1000) + 600,
  legal_version: 'legal-v1',
}
const clients: QueryClient[] = []
beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
})
afterEach(() => {
  clients.forEach((client) => client.clear())
  clients.length = 0
})

async function renderRegistration(
  initial: TelegramRegistrationPending | null = pending
) {
  const complete = vi.fn().mockResolvedValue(undefined)
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity },
      mutations: { retry: false },
    },
  })
  clients.push(client)
  client.setQueryData(['status'], {
    site_profile: 'ru',
    telegram_oauth: true,
    telegram_registration: true,
    turnstile_check: true,
    turnstile_site_key: 'site-fixture',
    user_agreement_enabled: true,
    privacy_policy_enabled: true,
  })
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <TelegramRegistration
          initialPending={initial ?? undefined}
          onComplete={complete}
        />
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  await screen.findByRole('heading', {
    name: 'Create your account with Telegram',
  })
  return { complete, router }
}

it('requires consent and a fresh human check, then submits the shown ceremony, legal version and consent', async () => {
  const user = userEvent.setup()
  const post = vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: true, data: { completed: 'fixture-only' } },
  })
  const { complete } = await renderRegistration()
  const button = screen.getByRole('button', { name: 'Create account' })
  expect(button).toBeDisabled()
  await user.click(screen.getByRole('checkbox'))
  expect(button).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Verify signup' }))
  await user.click(button)
  await waitFor(() =>
    expect(complete).toHaveBeenCalledWith({ completed: 'fixture-only' })
  )
  expect(post).toHaveBeenCalledWith(
    '/api/oauth/telegram/registration',
    {
      agreed: true,
      legal_version: 'legal-v1',
      registration_id: 'fixture-ceremony',
    },
    expect.objectContaining({
      headers: { 'CF-Turnstile-Response': 'cloudflare-fixture-token' },
      skipAuthRefresh: true,
    })
  )
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  expect(
    screen.getByRole('link', { name: 'Sign in to an existing account' })
  ).toHaveAttribute('href', '/sign-in')
})

it('recovers pending registration from HttpOnly browser cookies on reload', async () => {
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValue({ data: { success: true, data: pending } })
  await renderRegistration(null)
  expect(await screen.findByText('Telegram User')).toBeVisible()
  expect(get).toHaveBeenCalledWith(
    '/api/oauth/telegram/registration',
    expect.objectContaining({ skipAuthRefresh: true })
  )
})

it('a failed completion resets verification and allows reloading updated agreement metadata', async () => {
  const user = userEvent.setup()
  vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: false, message: 'Registration must be restarted' },
  })
  const get = vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: { ...pending, legal_version: 'legal-v2' } },
  })
  const { complete } = await renderRegistration()
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: 'Verify signup' }))
  await user.click(screen.getByRole('button', { name: 'Create account' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Registration must be restarted'
  )
  expect(complete).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Create account' })).toBeDisabled()
  await user.click(
    screen.getByRole('button', { name: 'Reload registration details' })
  )
  await waitFor(() => expect(get).toHaveBeenCalled())
  expect(screen.getByRole('checkbox')).not.toBeChecked()
})

it('an expired pending registration offers a new Telegram login and cannot create an account', async () => {
  const { complete } = await renderRegistration({ ...pending, expires_at: 1 })
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Telegram registration expired. Start Telegram login again.'
  )
  expect(
    screen.queryByRole('button', { name: 'Create account' })
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole('link', { name: 'Start Telegram login again' })
  ).toHaveAttribute('href', '/sign-in')
  expect(complete).not.toHaveBeenCalled()
})

it('submitting twice while completion is pending sends a single registration request', async () => {
  const user = userEvent.setup()
  let resolve!: (value: unknown) => void
  const post = vi.spyOn(api, 'post').mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done
      })
  )
  await renderRegistration()
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: 'Verify signup' }))
  await user.dblClick(screen.getByRole('button', { name: 'Create account' }))
  expect(post).toHaveBeenCalledTimes(1)
  await act(async () =>
    resolve({ data: { success: true, data: { completed: true } } })
  )
})
