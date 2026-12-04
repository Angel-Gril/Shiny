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
import { afterEach, expect, it } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { completeTelegramRegistration } from '../telegram-registration'

const previous = api.defaults.adapter
afterEach(() => {
  api.defaults.adapter = previous
  useAuthStore.getState().auth.reset()
})

it('an anonymous visitor can submit the verified Telegram registration without requiring an existing login session', async () => {
  useAuthStore.getState().auth.reset()
  const requests: string[] = []
  api.defaults.adapter = async (config) => {
    requests.push(config.url || '')
    expect(config.url).toBe('/api/oauth/telegram/registration')
    expect(JSON.parse(config.data)).toEqual({
      registration_id: 'ceremony',
      legal_version: 'terms',
      agreed: true,
    })
    expect(config.headers.get('CF-Turnstile-Response')).toBe('fixture-human')
    return {
      data: { success: true, data: { registered: true } },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    }
  }
  await expect(
    completeTelegramRegistration('ceremony', 'terms', true, 'fixture-human')
  ).resolves.toEqual({ registered: true })
  expect(requests).toEqual(['/api/oauth/telegram/registration'])
})
