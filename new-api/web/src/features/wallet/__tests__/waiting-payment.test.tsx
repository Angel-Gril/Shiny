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
import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'
import { useRUPaymentStore } from '@/stores/ru-payment-store'

import { HostedPaymentStatusDialog } from '../components/dialogs/hosted-payment-status-dialog'
import { useRUPayment } from '../hooks/use-ru-payment'

const pendingOrder = {
  trade_no: 'HP-existing-order',
  provider: 'cashera',
  status: 'pending',
  payment_state: 'pending',
  payment_amount: '828.38',
  currency: 'RUB',
  credited_quota: 5000000,
  payment_check_status: 'pending',
  last_checked_at: 0,
  checkout_url: 'https://pay.cashera.cash/fixture',
}

const clients: QueryClient[] = []

afterEach(() => {
  clients.forEach((client) => client.clear())
  clients.length = 0
  useAuthStore.getState().auth.reset()
  useRUPaymentStore.getState().clear()
  sessionStorage.clear()
  focusManager.setFocused(undefined)
  vi.useRealTimers()
})

function PaymentHarness(props: { onCredited: () => void; enabled?: boolean }) {
  const payment = useRUPayment({
    enabled: props.enabled !== false,
    onCredited: props.onCredited,
  })
  return (
    <>
      {payment.current && (
        <Button onClick={() => payment.resume()}>Open existing order</Button>
      )}
      <HostedPaymentStatusDialog payment={payment} />
    </>
  )
}

function renderPayment(options: { saved?: boolean; enabled?: boolean } = {}) {
  useAuthStore
    .getState()
    .auth.setUser({ id: 17, username: 'payment-owner', role: 1 })
  if (options.saved !== false) {
    useRUPaymentStore.getState().setPending({
      userId: 17,
      provider: 'cashera',
      orderId: pendingOrder.trade_no,
    })
  }
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  clients.push(client)
  const onCredited = vi.fn()
  const rendered = render(
    <QueryClientProvider client={client}>
      <PaymentHarness onCredited={onCredited} enabled={options.enabled} />
    </QueryClientProvider>
  )
  return { ...rendered, client, onCredited }
}

describe('RU payment waiting and recovery', () => {
  it('resumes the saved checkout and refreshes the balance only after the server confirms credit', async () => {
    const user = userEvent.setup()
    let paid = false
    const get = vi.spyOn(api, 'get').mockImplementation(async (url) => ({
      data: {
        success: true,
        data: String(url).includes('/orders/')
          ? {
              ...pendingOrder,
              status: paid ? 'success' : 'pending',
              checkout_url: paid ? '' : pendingOrder.checkout_url,
            }
          : { items: [], total: 0 },
      },
    }))
    const post = vi.spyOn(api, 'post').mockImplementation(async () => {
      paid = true
      return {
        data: {
          success: true,
          data: { status: 'success', payment_check_status: 'paid' },
        },
      }
    })
    const { onCredited } = renderPayment()
    const link = await screen.findByRole('link', { name: 'Continue payment' })
    expect(link).toHaveAttribute('href', pendingOrder.checkout_url)
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByText('RUB 828.38')).toBeVisible()
    expect(onCredited).not.toHaveBeenCalled()
    await user.click(
      screen.getByRole('button', { name: 'Check payment status' })
    )
    expect(
      await screen.findByRole('heading', {
        name: 'Payment verified and credited',
      })
    ).toBeVisible()
    await waitFor(() => expect(onCredited).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenCalledWith('/api/user/payments/cashera/check', {
      trade_no: pendingOrder.trade_no,
    })
    expect(
      screen.queryByRole('link', { name: 'Continue payment' })
    ).not.toBeInTheDocument()
    expect(get).toHaveBeenCalledWith(
      '/api/user/payments/cashera/orders/HP-existing-order',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    await user.click(screen.getByRole('button', { name: 'Back to wallet' }))
    await waitFor(() => expect(useRUPaymentStore.getState().pending).toBeNull())
  })

  it('shows a retryable query error without claiming failure or creating a new order', async () => {
    const user = userEvent.setup()
    const get = vi
      .spyOn(api, 'get')
      .mockRejectedValue(new Error('network offline'))
    const post = vi.spyOn(api, 'post')
    renderPayment()
    expect(
      await screen.findByText(
        'Payment status is temporarily unavailable. Your order is saved; check again before paying again.'
      )
    ).toBeVisible()
    expect(useRUPaymentStore.getState().pending?.orderId).toBe(
      pendingOrder.trade_no
    )
    get.mockResolvedValue({ data: { success: true, data: pendingOrder } })
    await user.click(
      screen.getByRole('button', { name: 'Check payment status' })
    )
    expect(
      await screen.findByRole('link', { name: 'Continue payment' })
    ).toBeVisible()
    expect(post).not.toHaveBeenCalled()
  })

  it('discovers the users existing pending order when there is no saved browser reference', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url) => ({
      data: {
        success: true,
        data: String(url).includes('/orders/')
          ? pendingOrder
          : {
              items: [
                {
                  ...pendingOrder,
                  payment_provider: 'cashera',
                  payment_method: 'cashera',
                },
              ],
              total: 1,
            },
      },
    }))
    const post = vi.spyOn(api, 'post')
    renderPayment({ saved: false })
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: 'Open existing order' })
    )
    expect(
      await screen.findByRole('link', { name: 'Continue payment' })
    ).toBeVisible()
    expect(post).not.toHaveBeenCalled()
  })

  it('stops status polling after a terminal state', async () => {
    vi.useFakeTimers()
    let paid = false
    const get = vi.spyOn(api, 'get').mockImplementation(async (url) => ({
      data: {
        success: true,
        data: String(url).includes('/orders/')
          ? { ...pendingOrder, status: paid ? 'success' : 'pending' }
          : { items: [], total: 0 },
      },
    }))
    renderPayment()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    const initial = get.mock.calls.filter(([url]) =>
      String(url).includes('/orders/')
    ).length
    expect(initial).toBe(1)
    paid = true
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5001)
    })
    expect(
      screen.getByRole('heading', { name: 'Payment verified and credited' })
    ).toBeVisible()
    const final = get.mock.calls.filter(([url]) =>
      String(url).includes('/orders/')
    ).length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000)
    })
    expect(
      get.mock.calls.filter(([url]) => String(url).includes('/orders/')).length
    ).toBe(final)
  })

  it('keeps retrying a temporarily unavailable initial status and recovers without creating a new payment', async () => {
    vi.useFakeTimers()
    const get = vi
      .spyOn(api, 'get')
      .mockRejectedValue(new Error('network offline'))
    const post = vi.spyOn(api, 'post')
    renderPayment()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100)
    })
    expect(
      screen.getByText(
        'Payment status is temporarily unavailable. Your order is saved; check again before paying again.'
      )
    ).toBeVisible()
    get.mockResolvedValue({ data: { success: true, data: pendingOrder } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100)
    })
    expect(screen.getByRole('link', { name: 'Continue payment' })).toBeVisible()
    expect(post).not.toHaveBeenCalled()
  })

  it('pauses background polling while hidden and after the waiting dialog closes', async () => {
    vi.useFakeTimers()
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValue({ data: { success: true, data: pendingOrder } })
    renderPayment()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    focusManager.setFocused(false)
    const hiddenCalls = get.mock.calls.length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000)
    })
    expect(get.mock.calls.length).toBe(hiddenCalls)
    act(() => focusManager.setFocused(true))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(get.mock.calls.length).toBeGreaterThan(hiddenCalls)
    fireEvent.click(screen.getByRole('button', { name: 'Back to wallet' }))
    const closedCalls = get.mock.calls.length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000)
    })
    expect(get.mock.calls.length).toBe(closedCalls)
  })

  it('does not activate recovery on non-RU sites and clears saved references on account changes', async () => {
    const get = vi.spyOn(api, 'get')
    renderPayment({ enabled: false })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(get).not.toHaveBeenCalled()
    act(() =>
      useAuthStore
        .getState()
        .auth.setUser({ id: 18, username: 'another-account', role: 1 })
    )
    expect(useRUPaymentStore.getState().pending).toBeNull()
  })

  it('requires confirmation before starting another top-up and keeps the unpaid order in history', async () => {
    const user = userEvent.setup()
    vi.spyOn(api, 'get').mockImplementation(async (url) => ({
      data: {
        success: true,
        data: String(url).includes('/orders/')
          ? pendingOrder
          : {
              items: [
                {
                  ...pendingOrder,
                  payment_provider: 'cashera',
                  payment_method: 'cashera',
                },
              ],
              total: 1,
            },
      },
    }))
    const post = vi.spyOn(api, 'post')
    renderPayment()
    await screen.findByRole('link', { name: 'Continue payment' })
    await user.click(
      screen.getByRole('button', { name: 'Create another top-up' })
    )
    expect(useRUPaymentStore.getState().pending?.orderId).toBe(
      pendingOrder.trade_no
    )
    await user.click(screen.getByRole('button', { name: 'Start a new top-up' }))
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Open existing order' })
      ).not.toBeInTheDocument()
    )
    expect(useRUPaymentStore.getState().dismissed).toEqual([
      { userId: 17, provider: 'cashera', orderId: pendingOrder.trade_no },
    ])
    expect(post).not.toHaveBeenCalled()
  })

  it('does not rediscover failed or expired payment orders', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        success: true,
        data: {
          items: [
            {
              ...pendingOrder,
              status: 'expired',
              payment_provider: 'cashera',
              payment_method: 'cashera',
            },
            {
              ...pendingOrder,
              status: 'failed',
              payment_provider: 'cashera',
              payment_method: 'cashera',
            },
          ],
          total: 2,
        },
      },
    })
    renderPayment({ saved: false })
    await waitFor(() => expect(get).toHaveBeenCalled())
    expect(
      screen.queryByRole('button', { name: 'Open existing order' })
    ).not.toBeInTheDocument()
    expect(useRUPaymentStore.getState().pending).toBeNull()
  })
})

it('a missing saved order can be dismissed only after explicit confirmation so new top-ups remain possible', async () => {
  const user = userEvent.setup()
  vi.spyOn(api, 'get').mockImplementation(async (url) => ({
    data: String(url).includes('/orders/')
      ? { success: false, message: 'Order not found' }
      : { success: true, data: { items: [], total: 0 } },
  }))
  const post = vi.spyOn(api, 'post')
  renderPayment()
  await screen.findByText(
    'Payment status is temporarily unavailable. Your order is saved; check again before paying again.'
  )
  await user.click(
    screen.getByRole('button', { name: 'Create another top-up' })
  )
  expect(useRUPaymentStore.getState().pending?.orderId).toBe(
    pendingOrder.trade_no
  )
  await user.click(screen.getByRole('button', { name: 'Start a new top-up' }))
  await waitFor(() => expect(useRUPaymentStore.getState().pending).toBeNull())
  expect(
    screen.queryByRole('button', { name: 'Open existing order' })
  ).not.toBeInTheDocument()
  expect(post).not.toHaveBeenCalled()
})
