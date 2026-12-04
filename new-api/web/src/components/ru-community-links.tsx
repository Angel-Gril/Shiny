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
import { useTranslation } from 'react-i18next'

import type { SystemStatus } from '@/features/auth/types'
import { useStatus } from '@/hooks/use-status'
import { cn } from '@/lib/utils'

export function RUCommunityLinks(props: { className?: string }) {
  const { status } = useStatus()
  return <RUPublicContactLinks status={status} className={props.className} />
}

export function RUPublicContactLinks(props: {
  status?: SystemStatus | null
  className?: string
}) {
  const { t } = useTranslation()
  const status = props.status
  if (status?.site_profile !== 'ru' || !status.public_links) return null
  const links = status.public_links
  const entries = [
    { label: t('Telegram channel'), value: links.telegram_channel_url },
    { label: t('Community chat'), value: links.telegram_group_url },
    { label: t('Contact support'), value: links.support_url },
  ].flatMap((entry) => {
    if (!entry.value) return []
    try {
      const url = new URL(entry.value)
      if (url.protocol !== 'https:' || url.username || url.password) return []
      return [{ label: entry.label, href: url.href }]
    } catch {
      return []
    }
  })
  if (
    links.support_email &&
    /^[^\s@<>:?&#]+@[^\s@<>:?&#]+\.[^\s@<>:?&#]+$/.test(links.support_email)
  ) {
    entries.push({
      label: t('Email support'),
      href: `mailto:${links.support_email}`,
    })
  }
  if (!entries.length) return null
  return (
    <nav
      aria-label={t('Community and support')}
      className={cn(
        'text-muted-foreground flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs',
        props.className
      )}
    >
      {entries.map((entry) => (
        <a
          key={entry.label}
          href={entry.href}
          target='_blank'
          rel='noopener noreferrer'
          className='hover:text-primary rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4'
        >
          {entry.label}
        </a>
      ))}
    </nav>
  )
}
