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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'

import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'
import { useRUPaymentStore } from '@/stores/ru-payment-store'

import { getUserBillingHistory } from '../api'
import {
  checkHostedPayment,
  getHostedPaymentStatus,
  isHostedPayment,
} from '../lib/hosted-payment'
import type { TopupRecord } from '../types'
import type { HostedCheckoutCreated } from './use-payment'

export function useRUPayment(options: {
  enabled: boolean
  onCredited: () => void | Promise<void>
}) {
  const onCredited = options.onCredited
  const userId = useAuthStore((state) => state.auth.user?.id)
  const pending = useRUPaymentStore((state) => state.pending)
  const setPending = useRUPaymentStore((state) => state.setPending)
  const dismissed = useRUPaymentStore((state) => state.dismissed)
  const dismiss = useRUPaymentStore((state) => state.dismiss)
  const current = options.enabled && pending?.userId === userId ? pending : null
  const [open, setOpen] = useState(Boolean(current))
  const [stoppedOrder, setStoppedOrder] = useState<string | null>(null)
  const pollStopped = stoppedOrder === current?.orderId
  const queryClient = useQueryClient()
  const creditedOrder = useRef('')

  const discovery = useQuery({
    queryKey: ['ru-payment-discovery', userId, dismissed],
    enabled: options.enabled && Boolean(userId) && !current,
    staleTime: 30000,
    refetchOnWindowFocus: false,
    meta: { errorToast: false, errorRedirect: false },
    queryFn: async () => {
      const response = requireServerSuccess(
        await getUserBillingHistory(1, 10, '')
      )
      return (
        response.data?.items.find(
          (record) =>
            record.status === 'pending' &&
            !dismissed.some(
              (item) =>
                item.userId === userId && item.orderId === record.trade_no
            ) &&
            isHostedPayment(record.payment_provider || record.payment_method)
        ) ?? null
      )
    },
  })

  useEffect(() => {
    if (!current && options.enabled && userId && discovery.data) {
      const record = discovery.data
      setPending({
        userId,
        provider: record.payment_provider || record.payment_method,
        orderId: record.trade_no,
      })
    }
  }, [current, discovery.data, options.enabled, setPending, userId])

  useEffect(() => {
    const orderId = current?.orderId
    if (!open || !orderId) return
    const timer = window.setTimeout(
      () => setStoppedOrder(orderId),
      5 * 60 * 1000
    )
    return () => window.clearTimeout(timer)
  }, [open, current?.orderId])

  const status = useQuery({
    queryKey: [
      'ru-payment-status',
      userId,
      current?.provider,
      current?.orderId,
    ],
    enabled: Boolean(current),
    queryFn: async ({ signal }) => {
      if (!current) throw new Error('Order not found')
      const response = requireServerSuccess(
        await getHostedPaymentStatus(current.provider, current.orderId, signal)
      )
      if (!response.data) throw new Error('Order not found')
      return response.data
    },
    retry: 1,
    meta: { errorToast: false, errorRedirect: false },
    refetchOnWindowFocus: open,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      if (
        !open ||
        pollStopped ||
        (query.state.data && query.state.data.status !== 'pending')
      ) {
        return false
      }
      return 5000
    },
  })

  useEffect(() => {
    if (
      status.data?.status === 'success' &&
      creditedOrder.current !== status.data.trade_no
    ) {
      creditedOrder.current = status.data.trade_no
      void onCredited()
      void queryClient.invalidateQueries({
        queryKey: ['ru-payment-discovery', userId],
      })
    }
  }, [onCredited, queryClient, status.data, userId])

  const check = useMutation({
    mutationFn: async () => {
      if (!current) throw new Error('Order not found')
      return requireServerSuccess(
        await checkHostedPayment({
          trade_no: current.orderId,
          payment_method: current.provider,
        })
      )
    },
    onSuccess: async () => {
      await status.refetch()
    },
    meta: { errorToast: false },
  })

  const checkoutCreated = useCallback(
    (checkout: HostedCheckoutCreated) => {
      if (!userId || useAuthStore.getState().auth.user?.id !== userId) {
        throw new Error('Payment request failed')
      }
      setStoppedOrder(null)
      setPending({ userId, ...checkout })
      setOpen(true)
    },
    [setPending, userId]
  )

  const resume = useCallback(
    (record?: TopupRecord) => {
      setStoppedOrder(null)
      if (record && userId) {
        setPending({
          userId,
          provider: record.payment_provider || record.payment_method,
          orderId: record.trade_no,
        })
      }
      setOpen(true)
    },
    [setPending, userId]
  )

  const changeOpen = (nextOpen: boolean) => {
    if (nextOpen) setStoppedOrder(null)
    setOpen(nextOpen)
    if (
      !nextOpen &&
      current &&
      status.data &&
      status.data.status !== 'pending'
    ) {
      dismiss(current)
    }
  }

  const startAnother = () => {
    if (!current) return
    dismiss(current)
    setOpen(false)
  }

  return {
    current,
    open,
    changeOpen,
    resume,
    checkoutCreated,
    status,
    check,
    pollStopped,
    startAnother,
  }
}
