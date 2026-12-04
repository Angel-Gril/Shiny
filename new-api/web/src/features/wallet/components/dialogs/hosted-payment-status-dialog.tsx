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
import { CheckCircle2, Clock3, ExternalLink, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { CopyButton } from '@/components/copy-button'
import { Dialog } from '@/components/dialog'
import { StatusBadge } from '@/components/status-badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useIsMobile } from '@/hooks/use-mobile'
import { formatQuotaWithCurrency } from '@/lib/currency'

import type { useRUPayment } from '../../hooks/use-ru-payment'
import { getStatusConfig } from '../../lib/billing'
import { hostedCheckoutURL, paymentCheckLabels } from '../../lib/hosted-payment'

export function HostedPaymentStatusDialog(props: {
  payment: ReturnType<typeof useRUPayment>
}) {
  const { t } = useTranslation()
  const mobile = useIsMobile()
  const [confirmNew, setConfirmNew] = useState(false)
  const order = props.payment.status.data
  const paid = order?.status === 'success'
  const pending = order?.status === 'pending'
  const statusConfig = getStatusConfig(order?.status || 'pending')
  const checkoutURL = pending ? hostedCheckoutURL(order.checkout_url) : null

  return (
    <>
      <Dialog
        open={props.payment.open && Boolean(props.payment.current)}
        onOpenChange={props.payment.changeOpen}
        title={paid ? t('Payment verified and credited') : t('Payment status')}
        description={
          paid
            ? t('Your payment is verified and the wallet credit is available.')
            : t(
                'Complete payment at the checkout. Your balance updates after the payment is verified.'
              )
        }
        contentClassName='max-w-lg'
        bodyClassName='flex flex-col gap-5'
        footer={
          <Button
            variant='outline'
            onClick={() => props.payment.changeOpen(false)}
          >
            {t('Back to wallet')}
          </Button>
        }
      >
        <div
          className='flex items-center gap-3'
          role='status'
          aria-live='polite'
        >
          {paid ? (
            <CheckCircle2 className='text-success size-7' aria-hidden='true' />
          ) : (
            <Clock3
              className='text-muted-foreground size-7'
              aria-hidden='true'
            />
          )}
          <div className='flex min-w-0 flex-col gap-1'>
            <StatusBadge
              label={t(statusConfig.label)}
              variant={statusConfig.variant}
            />
            {pending && (
              <p className='text-muted-foreground text-sm'>
                {t(
                  'You can leave checkout open and wait here. Do not pay the same order twice.'
                )}
              </p>
            )}
          </div>
        </div>

        <dl className='grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm'>
          <dt className='text-muted-foreground'>{t('Order Number')}</dt>
          <dd className='flex min-w-0 items-center gap-1 justify-self-end'>
            <span className='min-w-0 break-all'>
              {props.payment.current?.orderId}
            </span>
            <CopyButton
              value={props.payment.current?.orderId || ''}
              size='sm'
            />
          </dd>
          {order && (
            <>
              <dt className='text-muted-foreground'>{t('Wallet credit')}</dt>
              <dd className='text-right'>
                {formatQuotaWithCurrency(order.credited_quota)}
              </dd>
              <dt className='text-muted-foreground'>{t('Payment amount')}</dt>
              <dd className='text-right'>
                {order.currency} {order.payment_amount}
              </dd>
            </>
          )}
        </dl>

        {props.payment.status.isLoading && (
          <Spinner aria-label={t('Loading...')} />
        )}
        {(props.payment.status.isError || props.payment.check.isError) && (
          <Alert>
            <AlertDescription>
              {t(
                'Payment status is temporarily unavailable. Your order is saved; check again before paying again.'
              )}
            </AlertDescription>
          </Alert>
        )}
        {pending &&
          order.payment_check_status &&
          !['pending', 'paid'].includes(order.payment_check_status) && (
            <Alert>
              <AlertDescription>
                {t(
                  paymentCheckLabels[order.payment_check_status] ||
                    'Payment needs support verification'
                )}
              </AlertDescription>
            </Alert>
          )}
        {props.payment.pollStopped && pending && (
          <p className='text-muted-foreground text-sm'>
            {t(
              'Automatic updates paused. Check the existing order before starting another payment.'
            )}
          </p>
        )}
        {order && !pending && !paid && (
          <p className='text-muted-foreground text-sm'>
            {t(
              'This checkout is no longer available. If money was debited, contact support with the order number.'
            )}
          </p>
        )}
        <div className='flex flex-col gap-2 sm:flex-row'>
          {checkoutURL && (
            <Button
              role='link'
              render={
                <a
                  href={checkoutURL}
                  target={mobile ? '_self' : '_blank'}
                  rel='noopener noreferrer'
                />
              }
            >
              <ExternalLink aria-hidden='true' data-icon='inline-start' />
              {t('Continue payment')}
            </Button>
          )}
          {(pending || !order) && (
            <Button
              variant='outline'
              disabled={
                props.payment.check.isPending || props.payment.status.isFetching
              }
              onClick={() => {
                if (!order) void props.payment.status.refetch()
                else props.payment.check.mutate()
              }}
            >
              <RefreshCw aria-hidden='true' data-icon='inline-start' />
              {t(
                props.payment.check.isPending
                  ? 'Verifying...'
                  : 'Check payment status'
              )}
            </Button>
          )}
        </div>
        {(pending || props.payment.status.isError) && (
          <Button variant='ghost' onClick={() => setConfirmNew(true)}>
            {t('Create another top-up')}
          </Button>
        )}
      </Dialog>
      <ConfirmDialog
        open={confirmNew}
        onOpenChange={setConfirmNew}
        title={t('Create another payment?')}
        desc={t(
          'The existing order may still be processed. Creating another order does not cancel it. Check its status before paying again.'
        )}
        confirmText={t('Start a new top-up')}
        handleConfirm={() => {
          setConfirmNew(false)
          props.payment.startAnother()
        }}
      />
    </>
  )
}
