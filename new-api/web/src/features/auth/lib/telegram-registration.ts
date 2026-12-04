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
import { api } from '@/lib/api'
import {
  authRequestOptions,
  authResult,
  AuthOperationError,
} from '@/lib/secure-verification'

export interface TelegramRegistrationPending {
  action: 'telegram_registration'
  display_name: string
  expires_at: number
  legal_version: string
  registration_id: string
}

export function isTelegramRegistrationPending(
  value: unknown
): value is TelegramRegistrationPending {
  if (!value || typeof value !== 'object') return false
  const data = value as Partial<TelegramRegistrationPending>
  return (
    data.action === 'telegram_registration' &&
    typeof data.display_name === 'string' &&
    typeof data.expires_at === 'number' &&
    Number.isFinite(data.expires_at) &&
    typeof data.legal_version === 'string' &&
    data.legal_version.length > 0 &&
    typeof data.registration_id === 'string' &&
    data.registration_id.length > 0
  )
}

export async function getTelegramRegistration(
  signal?: AbortSignal
): Promise<TelegramRegistrationPending> {
  const result = await authResult(
    api.get('/api/oauth/telegram/registration', {
      ...authRequestOptions,
      skipAuthRefresh: true,
      signal,
    })
  )
  if (!isTelegramRegistrationPending(result)) {
    throw new AuthOperationError(
      'Telegram registration is unavailable. Start Telegram login again.'
    )
  }
  return result
}

export async function completeTelegramRegistration(
  registrationId: string,
  legalVersion: string,
  agreed: boolean,
  turnstile: string
): Promise<unknown> {
  return authResult(
    api.post(
      '/api/oauth/telegram/registration',
      {
        agreed,
        legal_version: legalVersion,
        registration_id: registrationId,
      },
      {
        ...authRequestOptions,
        skipAuthRefresh: true,
        headers: { 'CF-Turnstile-Response': turnstile },
      }
    )
  )
}
