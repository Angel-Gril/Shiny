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
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { RUCommunityLinks } from '@/components/ru-community-links'
import { Turnstile } from '@/components/turnstile'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useStatus } from '@/hooks/use-status'
import { AuthOperationError } from '@/lib/secure-verification'

import { AuthLayout } from '../auth-layout'
import { useTurnstile } from '../hooks/use-turnstile'
import {
  completeTelegramRegistration,
  getTelegramRegistration,
  type TelegramRegistrationPending,
} from '../lib/telegram-registration'
import { LegalConsent } from './legal-consent'

export function TelegramRegistration(props: {
  initialPending?: TelegramRegistrationPending
  onComplete: (result: unknown) => Promise<unknown>
}) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const verification = useTurnstile()
  const [agreed, setAgreed] = useState(false)
  const [widgetKey, setWidgetKey] = useState(0)
  const [expired, setExpired] = useState(false)
  const submitting = useRef(false)
  const registration = useQuery({
    queryKey: [
      'telegram-registration',
      props.initialPending?.expires_at ?? 'recover',
      props.initialPending?.legal_version ?? '',
    ],
    queryFn: ({ signal }) => getTelegramRegistration(signal),
    initialData: props.initialPending,
    staleTime: props.initialPending ? Infinity : 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    meta: { errorToast: false, errorRedirect: false },
  })
  const pending = registration.data
  useEffect(() => {
    if (!pending) return
    const remaining = pending.expires_at * 1000 - Date.now()
    setExpired(remaining <= 0)
    if (remaining <= 0) return
    const timeout = window.setTimeout(() => setExpired(true), remaining)
    return () => window.clearTimeout(timeout)
  }, [pending])
  const requiresConsent = Boolean(
    status?.user_agreement_enabled || status?.privacy_policy_enabled
  )
  const createAccount = useMutation({
    mutationFn: async () => {
      if (
        !pending ||
        expired ||
        (requiresConsent && !agreed) ||
        !verification.validateTurnstile()
      ) {
        throw new AuthOperationError(
          'Telegram registration is unavailable. Start Telegram login again.'
        )
      }
      const result = await completeTelegramRegistration(
        pending.registration_id,
        pending.legal_version,
        !requiresConsent || agreed,
        verification.turnstileToken
      )
      await props.onComplete(result)
    },
    retry: false,
    onSettled: () => {
      submitting.current = false
      verification.setTurnstileToken('')
      setWidgetKey((value) => value + 1)
    },
    meta: { errorToast: false, errorRedirect: false },
  })
  const reload = async () => {
    setAgreed(false)
    verification.setTurnstileToken('')
    setWidgetKey((value) => value + 1)
    createAccount.reset()
    await registration.refetch()
  }
  const error = registration.error || createAccount.error
  let message = error ? AuthOperationError.from(error).message : ''
  if (expired) {
    message = 'Telegram registration expired. Start Telegram login again.'
  }

  return (
    <AuthLayout>
      <div className='w-full min-w-0 space-y-6'>
        <div className='space-y-3'>
          <h2 className='text-2xl font-semibold tracking-tight'>
            {t('Create your account with Telegram')}
          </h2>
          <p className='text-muted-foreground text-sm'>
            {t(
              'Your Telegram identity is verified. Confirm below to create a separate account. Email is optional and can be added later.'
            )}
          </p>
          {pending && (
            <p className='text-sm font-medium break-words'>
              {pending.display_name}
            </p>
          )}
        </div>
        {registration.isPending && (
          <div role='status' className='flex items-center gap-2 text-sm'>
            <Spinner />
            {t('Loading registration details...')}
          </div>
        )}
        {message && (
          <Alert role='alert'>
            <AlertDescription>{t(message)}</AlertDescription>
          </Alert>
        )}
        {pending && !expired && (
          <form
            className='space-y-4'
            onSubmit={(event) => {
              event.preventDefault()
              if (submitting.current || createAccount.isPending) return
              submitting.current = true
              createAccount.mutate()
            }}
          >
            {verification.isTurnstileEnabled && (
              <Turnstile
                key={widgetKey}
                action='signup'
                siteKey={verification.turnstileSiteKey}
                onVerify={verification.setTurnstileToken}
              />
            )}
            <LegalConsent
              status={status}
              checked={agreed}
              onCheckedChange={setAgreed}
            />
            <Button
              type='submit'
              className='w-full'
              disabled={
                createAccount.isPending ||
                registration.isFetching ||
                !status ||
                (requiresConsent && !agreed) ||
                (verification.isTurnstileEnabled &&
                  !verification.turnstileToken)
              }
            >
              {createAccount.isPending && <Spinner />}
              {t('Create account')}
            </Button>
          </form>
        )}
        {error && (
          <Button
            type='button'
            variant='outline'
            className='w-full whitespace-normal'
            disabled={registration.isFetching}
            onClick={() => void reload()}
          >
            {t('Reload registration details')}
          </Button>
        )}
        <div className='space-y-3 text-sm'>
          <p className='text-muted-foreground'>
            {t(
              'Already have an account? Sign in to it and link Telegram in account security to keep your existing balance and keys.'
            )}
          </p>
          <Link
            to='/sign-in'
            className='text-primary block underline underline-offset-4'
          >
            {t('Sign in to an existing account')}
          </Link>
          {(expired || error) && (
            <Link
              to='/sign-in'
              className='text-primary block underline underline-offset-4'
            >
              {t('Start Telegram login again')}
            </Link>
          )}
        </div>
        <RUCommunityLinks />
      </div>
    </AuthLayout>
  )
}
