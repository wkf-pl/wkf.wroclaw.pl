'use client'

import type { groupNavItems } from '@payloadcms/ui/shared'
import type { NavPreferences } from 'payload'

import { getTranslation } from '@payloadcms/translations'
import { Link, NavGroup, useConfig, useTranslation } from '@payloadcms/ui'
import { EntityType } from '@payloadcms/ui/shared'
import { usePathname } from 'next/navigation.js'
import { formatAdminURL } from 'payload/shared'
import { Fragment } from 'react'

import { AdminNavIcon } from './AdminNavIcon'

const baseClass = 'nav'

export function AdminNavClient({
  groups,
  navPreferences,
}: {
  groups: ReturnType<typeof groupNavItems>
  navPreferences: NavPreferences
}) {
  const pathname = usePathname()
  const {
    config: {
      routes: { admin: adminRoute },
    },
  } = useConfig()
  const { i18n } = useTranslation()
  return (
    <Fragment>
      {groups.map(({ entities, label }) => (
        <NavGroup isOpen={navPreferences.groups?.[label]?.open} key={label} label={label}>
          {entities.map(({ slug, type, label: entityLabel }) => {
            const href = formatAdminURL({
              adminRoute,
              path: type === EntityType.collection ? `/collections/${slug}` : `/globals/${slug}`,
            })
            return (
              <AdminNavLink
                href={href}
                id={type === EntityType.collection ? `nav-${slug}` : `nav-global-${slug}`}
                isActive={isActivePath(pathname, href)}
                isExact={pathname === href}
                key={href}
                label={getTranslation(entityLabel, i18n)}
                iconName={slug}
              />
            )
          })}
        </NavGroup>
      ))}
      <NavGroup isOpen={navPreferences.groups?.Pomoc?.open} label="Pomoc">
        <Link
          className={`${baseClass}__link`}
          href="/instrukcja-panelu"
          prefetch={false}
          rel="noopener"
          target="_blank"
        >
          <AdminNavIcon name="user-guide" />
          <span className={`${baseClass}__link-label`}>Instrukcja obsługi</span>
        </Link>
      </NavGroup>
    </Fragment>
  )
}

function AdminNavLink({
  href,
  id,
  iconName,
  isActive,
  isExact,
  label,
}: {
  href: string
  id: string
  iconName: string
  isActive: boolean
  isExact: boolean
  label: string
}) {
  const content = (
    <>
      {isActive && <div className={`${baseClass}__link-indicator`} />}
      <AdminNavIcon name={iconName} />
      <span className={`${baseClass}__link-label`}>{label}</span>
    </>
  )

  if (isExact) {
    return (
      <div className={`${baseClass}__link`} id={id}>
        {content}
      </div>
    )
  }

  return (
    <Link className={`${baseClass}__link`} href={href} id={id} prefetch={false}>
      {content}
    </Link>
  )
}

function isActivePath(pathname: string, href: string) {
  return pathname.startsWith(href) && ['/', undefined].includes(pathname[href.length])
}
