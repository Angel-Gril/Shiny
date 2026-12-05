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
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { OAuthCallback } from '@/routes/oauth/$provider'

import {
  OAUTH_POPUP_CALLBACK_MESSAGE,
  OAUTH_POPUP_RESULT_MESSAGE,
} from '../../constants'
import { markOAuthPopup } from '../../lib/oauth-callback-mode'

const pending = {
  registration_id: 'fixture-ceremony',
  action: 'telegram_registration',
  display_name: 'Telegram fixture user',
  expires_at: Math.floor(Date.now() / 1000) + 600,
  legal_version: 'v1',
}
const clients: QueryClient[] = []
beforeEach(() => {
  sessionStorage.clear()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
})
afterEach(() => {
  clients.forEach((client) => client.clear())
  clients.length = 0
  sessionStorage.clear()
})

async function callback(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  clients.push(client)
  client.setQueryData(['status'], {
    site_profile: 'ru',
    system_name: 'Shiny RU',
    telegram_oauth: true,
    turnstile_check: false,
  })
  const root = createRootRoute()
  const authRoute = createRoute({
    getParentRoute: () => root,
    path: '/oauth/$provider',
    component: OAuthCallback,
  })
  const signIn = createRoute({
    getParentRoute: () => root,
    path: '/sign-in',
    component: () => <h1>Sign in destination</h1>,
  })
  const dashboard = createRoute({
    getParentRoute: () => root,
    path: '/dashboard',
    component: () => <h1>Dashboard destination</h1>,
  })
  const router = createRouter({
    routeTree: root.addChildren([authRoute, signIn, dashboard]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  await act(() => router.load())
  return router
}

it('a verified new TG identity opens consent instead of treating its pending descriptor as a login session', async () => {
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValue({ data: { success: true, data: pending } })
  sessionStorage.setItem('oauth_login_redirect:flow-state', '/wallet')
  const router = await callback(
    '/oauth/telegram?code=one-time-code&state=flow-state'
  )
  expect(
    await screen.findByRole('heading', {
      name: 'Create your account with Telegram',
    })
  ).toBeVisible()
  await waitFor(() =>
    expect(router.state.location.searchStr).toBe('?redirect=%2Fwallet')
  )
  expect(router.state.location.pathname).toBe('/oauth/telegram')
  expect(router.state.location.searchStr).not.toContain('one-time-code')
  expect(
    get.mock.calls.filter(([url]) => url === '/api/oauth/telegram')
  ).toHaveLength(1)
  expect(screen.queryByText('Dashboard destination')).not.toBeInTheDocument()
})

it('opening the cleaned callback URL recovers pending registration from the server rather than replaying an OAuth code', async () => {
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValue({ data: { success: true, data: pending } })
  await callback('/oauth/telegram?redirect=%2Fwallet')
  expect(await screen.findByText('Telegram fixture user')).toBeVisible()
  expect(get).toHaveBeenCalledWith(
    '/api/oauth/telegram/registration',
    expect.any(Object)
  )
  expect(get.mock.calls.some(([url]) => url === '/api/oauth/telegram')).toBe(
    false
  )
})

it('an unsuccessful ordinary provider login preserves the existing sign-in failure destination without registration recovery', async () => {
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValue({ data: { success: false, message: 'OAuth failed' } })
  const router = await callback(
    '/oauth/github?code=ordinary-code&state=ordinary-state'
  )
  expect(
    await screen.findByRole('heading', { name: 'Sign in destination' })
  ).toBeVisible()
  expect(router.state.location.pathname).toBe('/sign-in')
  expect(
    get.mock.calls.some(([url]) => String(url).includes('/registration'))
  ).toBe(false)
})

it('a marked desktop login callback hands its code to the matching parent without exchanging it in the popup', async () => {
  const parent = { closed: false, postMessage: vi.fn() }
  const original = window.opener
  Object.defineProperty(window, 'opener', { configurable: true, value: parent })
  const close = vi.spyOn(window, 'close').mockImplementation(() => {})
  const get = vi.spyOn(api, 'get')
  try {
    markOAuthPopup(sessionStorage, 'telegram', 'popup-state', 'login')
    await callback('/oauth/telegram?code=popup-code&state=popup-state')
    expect(parent.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: OAUTH_POPUP_CALLBACK_MESSAGE,
        intent: 'login',
        provider: 'telegram',
        state: 'popup-state',
        code: 'popup-code',
      }),
      window.location.origin
    )
    expect(get.mock.calls.some(([url]) => url === '/api/oauth/telegram')).toBe(
      false
    )
    const result = new MessageEvent('message', {
      origin: window.location.origin,
      data: {
        type: OAUTH_POPUP_RESULT_MESSAGE,
        intent: 'login',
        provider: 'telegram',
        state: 'popup-state',
        success: true,
      },
    })
    Object.defineProperty(result, 'source', { value: parent })
    act(() => window.dispatchEvent(result))
    expect(close).toHaveBeenCalled()
  } finally {
    Object.defineProperty(window, 'opener', {
      configurable: true,
      value: original,
    })
  }
})
