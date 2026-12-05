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
  createRootRoute,
  createRoute,
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor, act, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore, type AuthBundle } from '@/stores/auth-store'

import { OAUTH_POPUP_CALLBACK_MESSAGE } from '../../constants'
import { useTelegramLogin } from '../use-telegram-login'

const clients: QueryClient[] = []
let profile = 'ru'
let redirectTo = '/wallet'
const authorization = {
  success: true,
  data: {
    flow_token: 'state',
    authorization_url:
      'https://oauth.telegram.org/auth?origin=https%3A%2F%2Fexample.com',
  },
}
const pending = {
  action: 'telegram_registration',
  registration_id: 'ceremony',
  display_name: 'TG user',
  expires_at: Math.floor(Date.now() / 1000) + 600,
  legal_version: 'legal',
}
function Harness() {
  const login = useTelegramLogin(
    {
      site_profile: profile,
      telegram_oauth: true,
      telegram_oauth_configured: true,
    },
    redirectTo,
    async () => {
      useAuthStore.getState().auth.reset()
    }
  )
  return (
    <button
      type='button'
      onClick={() => void login.login()}
      disabled={login.isLoading}
    >
      {login.isLoading ? 'Waiting for Telegram' : 'Telegram login'}
    </button>
  )
}
async function fixture() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  clients.push(client)
  const root = createRootRoute()
  const signin = createRoute({
    getParentRoute: () => root,
    path: '/sign-in',
    component: Harness,
  })
  const wallet = createRoute({
    getParentRoute: () => root,
    path: '/wallet',
    component: () => <h1>Wallet destination</h1>,
  })
  const otp = createRoute({
    getParentRoute: () => root,
    path: '/otp',
    component: () => <h1>Verification destination</h1>,
  })
  const signup = createRoute({
    getParentRoute: () => root,
    path: '/oauth/$provider',
    component: () => <h1>Registration confirmation</h1>,
  })
  const router = createRouter({
    routeTree: root.addChildren([signin, wallet, otp, signup]),
    history: createMemoryHistory({ initialEntries: ['/sign-in'] }),
  })
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  await screen.findByRole('button', { name: 'Telegram login' })
  return { router, ...view }
}
function fakePopup(blockStorage = false) {
  const storage = new Map<string, string>()
  const popup = {
    closed: false,
    location: { replace: vi.fn() },
    postMessage: vi.fn(),
    sessionStorage: {
      setItem: (k: string, v: string) => {
        if (blockStorage) throw new Error('Storage blocked')
        storage.set(k, v)
      },
      getItem: (k: string) => storage.get(k) ?? null,
    },
    close: vi.fn(() => {
      popup.closed = true
    }),
  }
  vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window)
  return popup
}
function callback(popup: unknown, overrides: Record<string, unknown> = {}) {
  const event = new MessageEvent('message', {
    origin: location.origin,
    data: {
      type: OAUTH_POPUP_CALLBACK_MESSAGE,
      intent: 'login',
      provider: 'telegram',
      state: 'state',
      code: 'code',
      ...overrides,
    },
  })
  Object.defineProperty(event, 'source', { value: popup })
  window.dispatchEvent(event)
}
beforeEach(() => {
  profile = 'ru'
  redirectTo = '/wallet'
  useAuthStore.getState().auth.reset()
  sessionStorage.clear()
  vi.stubGlobal('innerWidth', 1440)
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(api, 'post').mockResolvedValue({ data: authorization })
})
afterEach(() => {
  cleanup()
  clients.forEach((c) => c.clear())
  clients.length = 0
  useAuthStore.getState().auth.reset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

it('a desktop signup closes its centered popup and continues confirmation in the original window', async () => {
  const popup = fakePopup()
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValue({ data: { success: true, data: pending } })
  const { router } = await fixture()
  await userEvent.click(screen.getByRole('button', { name: 'Telegram login' }))
  expect(window.open).toHaveBeenCalledWith(
    '',
    '_blank',
    expect.stringContaining('popup=yes,width=520,height=680')
  )
  await waitFor(() => expect(popup.location.replace).toHaveBeenCalled())
  expect(router.state.location.pathname).toBe('/sign-in')
  act(() => {
    callback({}, {})
    callback(popup, { state: 'unrelated' })
  })
  expect(get).not.toHaveBeenCalled()
  act(() => {
    callback(popup)
    callback(popup)
  })
  expect(
    await screen.findByRole('heading', { name: 'Registration confirmation' })
  ).toBeVisible()
  expect(router.state.location.searchStr).toBe('?redirect=%2Fwallet')
  expect(popup.closed).toBe(true)
  expect(get).toHaveBeenCalledTimes(1)
  expect(useAuthStore.getState().auth.user).toBeNull()
  expect(JSON.stringify(popup.postMessage.mock.calls)).not.toContain(
    'access_token'
  )
})

it('an existing account is logged in only in the parent and follows its original destination', async () => {
  const popup = fakePopup()
  const now = Math.floor(Date.now() / 1000)
  const bundle: AuthBundle = {
    access_token: 'fixture-only',
    token_type: 'Bearer',
    access_expires_at: now + 300,
    user: { id: 1, username: 'telegram-user', role: 1 },
    session: {
      sid: 'fixture-sid',
      current: true,
      login_method: 'oauth:telegram',
      ip: '127.0.0.1',
      user_agent: 'fixture',
      created_at: now,
      last_active_at: now,
      expires_at: now + 3600,
    },
  }
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: bundle },
  })
  await fixture()
  await userEvent.click(screen.getByRole('button', { name: 'Telegram login' }))
  await waitFor(() => expect(popup.location.replace).toHaveBeenCalled())
  act(() => callback(popup))
  expect(
    await screen.findByRole('heading', { name: 'Wallet destination' })
  ).toBeVisible()
  expect(useAuthStore.getState().auth.session?.sid).toBe('fixture-sid')
  expect(popup.closed).toBe(true)
  expect(JSON.stringify(popup.postMessage.mock.calls)).not.toContain(
    'fixture-only'
  )
})

it('an existing account verification challenge continues in the original page', async () => {
  const popup = fakePopup()
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: {
        require_verification: true,
        flow_token: 'fixture-flow',
        expires_at: Date.now() / 1000 + 300,
        methods: [{ method: '2fa', available: true }],
      },
    },
  })
  await fixture()
  await userEvent.click(screen.getByRole('button', { name: 'Telegram login' }))
  await waitFor(() => expect(popup.location.replace).toHaveBeenCalled())
  act(() => callback(popup))
  expect(
    await screen.findByRole('heading', { name: 'Verification destination' })
  ).toBeVisible()
  expect(
    useAuthStore.getState().auth.pendingLoginVerification?.redirectTo
  ).toBe('/wallet')
  expect(popup.closed).toBe(true)
})

it.each(['mobile', 'main', 'blocked', 'storage'] as const)(
  '%s uses the existing full-page authorization fallback',
  async (kind) => {
    if (kind === 'mobile') vi.stubGlobal('innerWidth', 390)
    if (kind === 'main') profile = ''
    const popup = fakePopup(kind === 'storage')
    if (kind === 'blocked') vi.mocked(window.open).mockReturnValue(null)
    await fixture()
    await userEvent.click(
      screen.getByRole('button', { name: 'Telegram login' })
    )
    await waitFor(() =>
      expect(window.open).toHaveBeenCalledWith(
        authorization.data.authorization_url,
        '_self'
      )
    )
    expect(popup.location.replace).not.toHaveBeenCalled()
    if (kind === 'mobile' || kind === 'main') {
      expect(window.open).not.toHaveBeenCalledWith(
        '',
        '_blank',
        expect.anything()
      )
    }
  }
)

it('unmounting the parent cancels and closes its unfinished window', async () => {
  const popup = fakePopup()
  const get = vi.spyOn(api, 'get')
  const view = await fixture()
  await userEvent.click(screen.getByRole('button', { name: 'Telegram login' }))
  await waitFor(() => expect(popup.location.replace).toHaveBeenCalled())
  view.unmount()
  expect(popup.closed).toBe(true)
  act(() => callback(popup))
  expect(get).not.toHaveBeenCalled()
})

it('closing the popup restores the login control without redeeming a code', async () => {
  const popup = fakePopup()
  const get = vi.spyOn(api, 'get')
  await fixture()
  await userEvent.click(screen.getByRole('button', { name: 'Telegram login' }))
  await waitFor(() => expect(popup.location.replace).toHaveBeenCalled())
  popup.closed = true
  expect(
    await screen.findByRole('button', { name: 'Telegram login' })
  ).toBeEnabled()
  expect(get).not.toHaveBeenCalled()
})

it('a different session created while Telegram is open is never replaced by the delayed callback', async () => {
  const popup = fakePopup()
  const get = vi.spyOn(api, 'get')
  await fixture()
  await userEvent.click(screen.getByRole('button', { name: 'Telegram login' }))
  await waitFor(() => expect(popup.location.replace).toHaveBeenCalled())
  const now = Date.now() / 1000
  act(() =>
    useAuthStore.getState().auth.setBundle({
      access_token: 'other-fixture',
      token_type: 'Bearer',
      access_expires_at: now + 300,
      user: { id: 99, username: 'another-account', role: 1 },
      session: {
        sid: 'another-session',
        current: true,
        login_method: 'password',
        ip: '127.0.0.1',
        user_agent: 'fixture',
        created_at: now,
        last_active_at: now,
        expires_at: now + 3600,
      },
    })
  )
  act(() => callback(popup))
  await waitFor(() => expect(popup.closed).toBe(true))
  expect(get).not.toHaveBeenCalled()
  expect(useAuthStore.getState().auth.user?.id).toBe(99)
})
