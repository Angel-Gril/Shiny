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
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRight, BookOpen, FileText, KeyRound, Wallet } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { getUserQuotaDates } from '@/features/dashboard/api'
import type { ApiKey } from '@/features/keys/types'
import { formatQuota } from '@/lib/format'
import { requireServerSuccess } from '@/lib/server-error-message'
import { dateToUnixTimestamp, getEndOfDay, toStartOfDay } from '@/lib/time'
import { useAuthStore } from '@/stores/auth-store'

interface RUPersonalCenterProps {
  activeKey: ApiKey | null
  keysLoading: boolean
  keysError: boolean
  balance: number
  requestCount: number
  onRetryKeys: () => void
}

export function RUPersonalCenter(props: RUPersonalCenterProps) {
  const { t } = useTranslation()
  const userId = useAuthStore((state) => state.auth.user?.id)
  const dayStart = toStartOfDay(Math.floor(Date.now() / 1000))
  const todayRange = useMemo(
    () => ({
      start_timestamp: dayStart,
      end_timestamp: dateToUnixTimestamp(
        getEndOfDay(new Date(dayStart * 1000))
      ),
    }),
    [dayStart]
  )
  const todayUsage = useQuery({
    queryKey: ['dashboard', 'ru', 'today-usage', userId, dayStart],
    queryFn: async () =>
      requireServerSuccess(
        await getUserQuotaDates({ ...todayRange, default_time: 'hour' })
      ),
    staleTime: 60 * 1000,
  })
  const spentToday = (todayUsage.data?.data ?? []).reduce(
    (sum, row) => sum + (Number(row.quota) || 0),
    0
  )

  let nextTitle = t('Connect your client')
  let nextDescription = t(
    'Your key and balance are ready. Choose a client to start using models.'
  )
  let nextDestination: '/keys' | '/wallet' | undefined
  if (props.requestCount > 0) {
    nextTitle = t('Continue using your API')
    nextDescription = t(
      'Manage your key, add funds, or review the cost of each request.'
    )
  }
  if (props.balance <= 0) {
    nextTitle = t('Add credits')
    nextDescription = t(
      'Add USD credit to your wallet. The checkout shows the amount payable in RUB.'
    )
    nextDestination = '/wallet'
  }
  if (!props.activeKey) {
    nextTitle = t('Create API Key')
    nextDescription = t(
      'Create or enable a key, then use the same key across available models.'
    )
    nextDestination = '/keys'
  }
  if (props.keysLoading || props.keysError) {
    nextTitle = props.keysError ? t('API key status unavailable') : t('Loading')
    nextDescription = t(
      'Your existing keys remain available on the API Keys page.'
    )
    nextDestination = '/keys'
  }

  let keyLabel = props.activeKey?.name || t('Choose an active API key')
  if (props.keysLoading) keyLabel = t('Loading')
  if (props.keysError) keyLabel = t('Temporarily unavailable')

  return (
    <section
      aria-label={t('Personal account')}
      className='bg-card min-w-0 overflow-hidden rounded-2xl border shadow-xs'
    >
      <div className='border-b p-4 sm:p-5'>
        <h2 className='text-lg font-semibold tracking-tight'>
          {t('Personal account')}
        </h2>
        <p className='text-muted-foreground mt-1 text-sm'>
          {t('Your balance, API key and next step in one place.')}
        </p>
      </div>
      <dl className='grid min-w-0 divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0'>
        <div className='min-w-0 p-4 sm:p-5'>
          <dt className='text-muted-foreground text-xs font-medium'>
            {t('Current Balance')}
          </dt>
          <dd className='mt-2 font-mono text-2xl font-semibold break-all tabular-nums'>
            {formatQuota(props.balance)}
          </dd>
          <p className='text-muted-foreground mt-1 text-xs'>
            {t('Wallet credit is measured in USD')}
          </p>
        </div>
        <div className='min-w-0 p-4 sm:p-5'>
          <dt className='text-muted-foreground text-xs font-medium'>
            {t('Spent today')}
          </dt>
          <dd className='mt-2 font-mono text-2xl font-semibold break-all tabular-nums'>
            {todayUsage.isSuccess ? formatQuota(spentToday) : '—'}
          </dd>
          {todayUsage.isError ? (
            <Button
              variant='link'
              size='sm'
              className='h-auto p-0 text-xs'
              onClick={() => void todayUsage.refetch()}
            >
              {t('Retry usage statistics')}
            </Button>
          ) : (
            <p className='text-muted-foreground mt-1 text-xs'>
              {todayUsage.isPending
                ? t('Loading')
                : t('Since midnight in your local time')}
            </p>
          )}
        </div>
        <div className='min-w-0 p-4 sm:p-5'>
          <dt className='text-muted-foreground text-xs font-medium'>
            {t('API Key')}
          </dt>
          <dd className='mt-2 text-base font-semibold break-words'>
            {keyLabel}
          </dd>
          {props.keysError ? (
            <Button
              variant='link'
              size='sm'
              className='h-auto p-0 text-xs'
              onClick={props.onRetryKeys}
            >
              {t('Retry API keys')}
            </Button>
          ) : (
            <p className='text-muted-foreground mt-1 text-xs'>
              {t('Copy or manage your key on the API Keys page')}
            </p>
          )}
        </div>
      </dl>
      <div className='bg-muted/25 flex flex-col items-stretch justify-between gap-4 border-t p-4 sm:flex-row sm:items-center sm:p-5'>
        <div className='min-w-0 flex-1'>
          <p className='text-muted-foreground text-xs font-medium'>
            {t('Next step')}
          </p>
          <h3 className='mt-1 text-base font-semibold'>{nextTitle}</h3>
          <p className='text-muted-foreground mt-1 max-w-2xl text-sm'>
            {nextDescription}
          </p>
        </div>
        <Button
          className='h-auto min-h-8 w-full whitespace-normal sm:w-auto'
          render={
            nextDestination ? (
              <Link to={nextDestination} />
            ) : (
              <a href='/docs/' />
            )
          }
        >
          {nextDestination ? nextTitle : t('Connection guide')}
          <ArrowRight data-icon='inline-end' />
        </Button>
      </div>
      <nav
        aria-label={t('Account actions')}
        className='flex flex-wrap gap-2 border-t p-4 sm:p-5'
      >
        <Button variant='outline' render={<Link to='/keys' />}>
          <KeyRound data-icon='inline-start' />
          {t('API Keys')}
        </Button>
        <Button variant='outline' render={<Link to='/wallet' />}>
          <Wallet data-icon='inline-start' />
          {t('Add credits')}
        </Button>
        <Button variant='outline' render={<a href='/docs/' />}>
          <BookOpen data-icon='inline-start' />
          {t('Connection guide')}
        </Button>
        <Button variant='outline' render={<Link to='/usage-logs' />}>
          <FileText data-icon='inline-start' />
          {t('Usage Logs')}
        </Button>
      </nav>
      <div className='flex min-w-0 items-center gap-2 border-t px-4 py-3 sm:px-5'>
        <span className='text-muted-foreground shrink-0 text-xs'>
          {t('API address')}
        </span>
        <code className='min-w-0 flex-1 text-xs break-all'>{`${window.location.origin}/v1`}</code>
        <CopyButton
          value={`${window.location.origin}/v1`}
          size='sm'
          aria-label={t('Copy API address')}
        />
      </div>
    </section>
  )
}
