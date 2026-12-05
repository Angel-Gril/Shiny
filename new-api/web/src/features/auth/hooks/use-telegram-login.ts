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
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { api } from '@/lib/api'
import { handleServerError } from '@/lib/handle-server-error'
import { AuthOperationError } from '@/lib/secure-verification'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import { createOAuthAuthorization } from '../api'
import { sanitizeAuthRedirect } from '../lib/auth-redirect'
import { rememberOAuthLoginRedirect } from '../lib/oauth-callback-mode'
import { openOAuthPopup, type OAuthPopupExchange } from '../lib/oauth-popup'
import { isTelegramRegistrationPending } from '../lib/telegram-registration'
import type { LoginResponse, SystemStatus } from '../types'
import { useAuthRedirect } from './use-auth-redirect'

export function useTelegramLogin(
  status: SystemStatus | null,
  redirectTo: string | undefined,
  resetSession: () => Promise<void>
) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { handleLoginResult } = useAuthRedirect()
  const handleResult = useRef(handleLoginResult)
  useEffect(() => {
    handleResult.current = handleLoginResult
  }, [handleLoginResult])
  const [isLoading, setLoading] = useState(false)
  const attempt = useRef<AbortController | null>(null)
  useEffect(
    () => () =>
      attempt.current?.abort(
        new AuthOperationError(
          'OAuth authorization was cancelled.',
          'AUTH_CANCELLED'
        )
      ),
    []
  )

  const login = async () => {
    if (attempt.current) return
    if (!status?.telegram_oauth_configured) {
      toast.error(
        t(
          'Telegram OAuth is not configured or enabled. Please contact your administrator.'
        )
      )
      return
    }
    const controller = new AbortController()
    attempt.current = controller
    setLoading(true)
    let exchange: OAuthPopupExchange | undefined
    let startingSession = useAuthStore.getState().auth.session?.sid
    const prepare = async (signal: AbortSignal) => {
      const authorization = await createOAuthAuthorization(
        'telegram',
        'login',
        undefined,
        signal
      )
      if (!authorization.authorizationUrl) {
        throw new AuthOperationError('Failed to initialize OAuth')
      }
      if (
        signal.aborted ||
        useAuthStore.getState().auth.session?.sid !== startingSession
      ) {
        throw new AuthOperationError(
          'OAuth authorization was cancelled.',
          'AUTH_CANCELLED'
        )
      }
      await resetSession()
      startingSession = undefined
      if (signal.aborted) {
        throw new AuthOperationError(
          'OAuth authorization was cancelled.',
          'AUTH_CANCELLED'
        )
      }
      return { state: authorization.state, url: authorization.authorizationUrl }
    }
    const redirect = async () => {
      const authorization = await prepare(controller.signal)
      rememberOAuthLoginRedirect(authorization.state, redirectTo)
      window.open(authorization.url, '_self')
    }
    try {
      const embedded = /Telegram|Android|iPhone|iPad|iPod/i.test(
        navigator.userAgent
      )
      if (status.site_profile !== 'ru' || window.innerWidth < 768 || embedded) {
        await redirect()
        return
      }
      const width = 520
      const height = 680
      const left = Math.max(0, window.screenX + (window.outerWidth - width) / 2)
      const top = Math.max(
        0,
        window.screenY + (window.outerHeight - height) / 2
      )
      try {
        exchange = await openOAuthPopup({
          provider: 'telegram',
          intent: 'login',
          signal: controller.signal,
          prepare,
          windowFeatures: `popup=yes,width=${width},height=${height},left=${Math.round(left)},top=${Math.round(top)}`,
        })
      } catch (error) {
        const failure = AuthOperationError.from(error)
        if (
          failure.code === 'OAUTH_POPUP_BLOCKED' ||
          failure.code === 'OAUTH_POPUP_STORAGE_UNAVAILABLE'
        ) {
          await redirect()
          return
        }
        throw failure
      }
      if (useAuthStore.getState().auth.session) {
        throw new AuthOperationError(
          'OAuth authorization was cancelled.',
          'AUTH_CANCELLED'
        )
      }
      const response = await api.get<LoginResponse>('/api/oauth/telegram', {
        params: {
          code: exchange.callback.code,
          state: exchange.callback.state,
          error: exchange.callback.error,
          error_description: exchange.callback.errorDescription,
        },
        signal: exchange.signal,
        skipAuthRefresh: true,
        skipBusinessError: true,
        skipErrorHandler: true,
        disableDuplicate: true,
      })
      const result = requireServerSuccess(response.data).data
      if (controller.signal.aborted || useAuthStore.getState().auth.session) {
        throw new AuthOperationError(
          'OAuth authorization was cancelled.',
          'AUTH_CANCELLED'
        )
      }
      exchange.finish({ success: true })
      if (isTelegramRegistrationPending(result)) {
        const target = sanitizeAuthRedirect(redirectTo, window.location.origin)
        await navigate({
          href: `/oauth/telegram${
            target ? `?redirect=${encodeURIComponent(target)}` : ''
          }`,
        })
      } else if (await handleResult.current(result, redirectTo)) {
        toast.success(t('Signed in successfully!'))
      }
    } catch (error) {
      exchange?.finish({ success: false })
      const failure = AuthOperationError.from(error)
      if (!controller.signal.aborted && failure.code !== 'AUTH_CANCELLED') {
        handleServerError(failure)
      }
    } finally {
      if (attempt.current === controller) {
        attempt.current = null
        if (!controller.signal.aborted) setLoading(false)
      }
    }
  }
  return { login, isLoading }
}
