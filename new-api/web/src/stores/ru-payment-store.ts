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
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import { useAuthStore } from './auth-store'

export interface PendingRUPayment {
  userId: number
  provider: string
  orderId: string
}

interface RUPaymentState {
  pending: PendingRUPayment | null
  dismissed: PendingRUPayment[]
  setPending: (pending: PendingRUPayment) => void
  dismiss: (pending: PendingRUPayment) => void
  clear: () => void
}

// Persist only the non-secret reference. Resumable checkout locations always
// come from the authenticated, ownership-checked server response.
export const useRUPaymentStore = create<RUPaymentState>()(
  persist(
    (set) => ({
      pending: null,
      dismissed: [],
      setPending: (pending) => set({ pending }),
      dismiss: (pending) =>
        set((state) => ({
          pending: null,
          dismissed: [
            ...state.dismissed.filter(
              (item) => item.orderId !== pending.orderId
            ),
            pending,
          ].slice(-20),
        })),
      clear: () => set({ pending: null, dismissed: [] }),
    }),
    {
      name: 'newapi:ru:pending-payment:v1',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({
        pending: state.pending,
        dismissed: state.dismissed,
      }),
    }
  )
)

useAuthStore.subscribe((state, previous) => {
  const previousUserId = previous.auth.user?.id
  const userId = state.auth.user?.id
  if (previousUserId !== userId && (previousUserId || userId)) {
    const pending = useRUPaymentStore.getState().pending
    if (
      (pending && pending.userId !== userId) ||
      useRUPaymentStore
        .getState()
        .dismissed.some((item) => item.userId !== userId)
    ) {
      useRUPaymentStore.getState().clear()
    }
  }
})
