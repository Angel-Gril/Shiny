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
import i18next from 'i18next'
import { useState, useCallback, useRef } from 'react'
import { toast } from 'sonner'

import { handleServerError } from '@/lib/handle-server-error'

import {
  calculateAmount,
  calculateStripeAmount,
  calculateWaffoAmount,
  calculateWaffoPancakeAmount,
  requestPayment,
  requestStripePayment,
  isApiSuccess,
} from '../api'
import {
  isStripePayment,
  isWaffoPayment,
  isWaffoPancakePayment,
  submitPaymentForm,
} from '../lib'
import {
  calculateHostedAmount,
  hostedCheckoutURL,
  isHostedPayment,
  requestHostedPayment,
} from '../lib/hosted-payment'
import type { AmountRequest, AmountResponse } from '../types'

// ============================================================================
// Payment Hook
// ============================================================================

type AmountCalculator = (request: AmountRequest) => Promise<AmountResponse>

export interface PaymentAmountCalculators {
  regular: AmountCalculator
  stripe: AmountCalculator
  waffo: AmountCalculator
  waffoPancake: AmountCalculator
}

const defaultPaymentAmountCalculators: PaymentAmountCalculators = {
  regular: calculateAmount,
  stripe: calculateStripeAmount,
  waffo: calculateWaffoAmount,
  waffoPancake: calculateWaffoPancakeAmount,
}

export async function requestPaymentAmount(
  topupAmount: number,
  paymentType: string,
  calculators: PaymentAmountCalculators = defaultPaymentAmountCalculators
): Promise<number> {
  if (isHostedPayment(paymentType)) {
    const response = await calculateHostedAmount(topupAmount, paymentType)
    return isApiSuccess(response) ? Number.parseFloat(response.data || '0') : 0
  }
  let calculator = calculators.regular
  if (isStripePayment(paymentType)) {
    calculator = calculators.stripe
  } else if (isWaffoPayment(paymentType)) {
    calculator = calculators.waffo
  } else if (isWaffoPancakePayment(paymentType)) {
    calculator = calculators.waffoPancake
  }

  const response = await calculator({ amount: topupAmount })
  if (!isApiSuccess(response) || !response.data) {
    return 0
  }

  return Number.parseFloat(response.data)
}

export interface HostedCheckoutCreated {
  provider: string
  orderId: string
}

export function usePayment(options?: {
  onHostedCheckout?: (checkout: HostedCheckoutCreated) => void
}) {
  const onHostedCheckout = options?.onHostedCheckout
  const [amount, setAmount] = useState<number>(0)
  const [calculating, setCalculating] = useState(false)
  const [processing, setProcessing] = useState(false)
  const quoteSequence = useRef(0)

  // Calculate payment amount
  const calculatePaymentAmount = useCallback(
    async (topupAmount: number, paymentType: string) => {
      const sequence = ++quoteSequence.current
      setAmount(0)
      try {
        setCalculating(true)
        const calculatedAmount = await requestPaymentAmount(
          topupAmount,
          paymentType
        )
        if (sequence === quoteSequence.current) {
          setAmount(calculatedAmount)
        }
        return calculatedAmount
      } catch {
        return 0
      } finally {
        if (sequence === quoteSequence.current) {
          setCalculating(false)
        }
      }
    },
    []
  )

  // Process payment
  const processPayment = useCallback(
    async (topupAmount: number, paymentType: string) => {
      let checkoutWindow: Window | null = null
      try {
        setProcessing(true)

        const isStripe = isStripePayment(paymentType)
        const amount = Math.floor(topupAmount)

        if (isHostedPayment(paymentType)) {
          if (onHostedCheckout && window.innerWidth >= 768) {
            checkoutWindow = window.open('', '_blank')
            if (checkoutWindow) checkoutWindow.opener = null
          }
          const response = await requestHostedPayment(amount, paymentType)
          if (!isApiSuccess(response)) {
            checkoutWindow?.close()
            handleServerError(response, i18next.t('Payment request failed'))
            return false
          }
          const checkoutURL = hostedCheckoutURL(response.data?.checkout_url)
          if (!checkoutURL) {
            checkoutWindow?.close()
            toast.error(i18next.t('Payment request failed'))
            return false
          }
          if (onHostedCheckout) {
            const orderId = response.data?.order_id
            if (
              typeof orderId !== 'string' ||
              !orderId ||
              orderId.length > 64
            ) {
              checkoutWindow?.close()
              toast.error(i18next.t('Payment request failed'))
              return false
            }
            onHostedCheckout({ provider: paymentType, orderId })
            if (checkoutWindow && !checkoutWindow.closed) {
              checkoutWindow.location.replace(checkoutURL)
            } else {
              window.location.assign(checkoutURL)
            }
            return true
          }
          window.location.assign(checkoutURL)
          return true
        }

        const response = isStripe
          ? await requestStripePayment({
              amount,
              payment_method: 'stripe',
            })
          : await requestPayment({
              amount,
              payment_method: paymentType,
            })

        if (!isApiSuccess(response)) {
          handleServerError(response, i18next.t('Payment request failed'))
          return false
        }

        // Handle Stripe payment
        if (isStripe && response.data?.pay_link) {
          window.open(response.data.pay_link as string, '_blank')
          toast.success(i18next.t('Redirecting to payment page...'))
          return true
        }

        // Handle non-Stripe payment
        if (!isStripe && response.data) {
          const url = (response as unknown as { url?: string }).url
          if (url) {
            submitPaymentForm(url, response.data)
            toast.success(i18next.t('Redirecting to payment page...'))
            return true
          }
        }

        return false
      } catch (error) {
        checkoutWindow?.close()
        handleServerError(error, i18next.t('Payment request failed'))
        return false
      } finally {
        setProcessing(false)
      }
    },
    [onHostedCheckout]
  )

  return {
    amount,
    calculating,
    processing,
    calculatePaymentAmount,
    processPayment,
    setAmount,
  }
}
