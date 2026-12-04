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
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RUCommunityLinks } from '../ru-community-links'

const state = vi.hoisted(() => ({ status: {} as Record<string, unknown> }))
vi.mock('@/hooks/use-status', () => ({
  useStatus: () => ({ status: state.status }),
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
afterEach(cleanup)

describe('RU community links', () => {
  it('uses shared public contact values and hides empty destinations', () => {
    state.status = {
      site_profile: 'ru',
      public_links: {
        telegram_channel_url: 'https://t.me/news',
        telegram_group_url: '',
        support_url: 'https://t.me/help',
        support_email: 'support@example.com',
      },
    }
    render(<RUCommunityLinks />)
    expect(
      screen.getByRole('link', { name: 'Telegram channel' })
    ).toHaveAttribute('href', 'https://t.me/news')
    expect(
      screen.getByRole('link', { name: 'Contact support' })
    ).toHaveAttribute('href', 'https://t.me/help')
    expect(screen.getByRole('link', { name: 'Email support' })).toHaveAttribute(
      'href',
      'mailto:support@example.com'
    )
    expect(
      screen.queryByRole('link', { name: 'Community chat' })
    ).not.toBeInTheDocument()
  })

  it('does not render contact navigation on the main site', () => {
    state.status = { public_links: { support_url: 'https://example.com' } }
    render(<RUCommunityLinks />)
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('omits unsafe or cleared contacts instead of restoring defaults', () => {
    state.status = {
      site_profile: 'ru',
      public_links: {
        telegram_channel_url: '',
        telegram_group_url: 'javascript:alert(1)',
        support_url: 'https://user:password@example.com',
        support_email: 'a@example.com\r\nBcc:other@example.com',
      },
    }
    render(<RUCommunityLinks />)
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })
})
