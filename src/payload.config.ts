import type { PayloadRequest } from 'payload'
import { getRequestRoles } from './modules/membership/role-access'
import { getUserGroupIds } from './modules/membership/user-group-membership'
import { sharedContentBlocks } from '@/blocks/contentLeafBlocks'
import { PasswordPolicyAudit } from '@/collections/PasswordPolicyAudit'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor, LinkFeature } from '@payloadcms/richtext-lexical'
import { pl } from '@payloadcms/translations/languages/pl'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { migrations } from '../migrations'

import {
  Topics,
  ContentListingItems,
  EventCycles,
  EventTypes,
  Events,
  Media,
  Locations,
  MemberProfiles,
  Pages,
  PageTemplates,
  Partners,
  Posts,
  Roles,
  Tags,
  TagGroups,
  UserGroups,
  Users,
  UrlAliases,
} from './collections'
import { ListingViews } from './collections/ListingViews'
import { ContentAuditLog } from './collections/ContentAuditLog'
import { mediaZipMegabyteLimit } from '@/modules/media/media-upload-limits'
import { memberProfilePhotoSizeLimit } from '@/modules/members/member-profile-photo-options'
import { contentAuditPlugin } from './modules/content-audit/plugin'
import { createEmailAdapter } from './email/create-email-adapter'
import {
  AdminNotice,
  Footer,
  HomepageHero,
  HomepageSections,
  Navigation,
  SiteSettings,
} from './globals'
import {
  getEnvironmentBoolean,
  getEnvironmentInteger,
  getOptionalEnvironmentVariable,
  getRequiredEnvironmentVariable,
} from './lib/env'
import { createStoragePlugins } from './storage/create-storage-plugins'
import { contentHierarchyPlugin } from './modules/content/hierarchy-plugin'
import { adminListSearchPlugin } from './modules/content/admin-list-search'
import {
  createRichTextLinkFields,
  resolveRichTextInternalLink,
  richTextInternalLinkCollections,
} from './modules/content/rich-text-links'

const fileName = fileURLToPath(import.meta.url)
const directoryName = path.dirname(fileName)
const serverURL = getOptionalEnvironmentVariable('SERVER_URL')
const runProductionMigrations = getEnvironmentBoolean('PAYLOAD_RUN_MIGRATIONS_ON_START')
const trustedOrigins = getTrustedOrigins(serverURL)
const adminDescription = 'Panel administracyjny Wrocławskiego Klubu Fantastyki'
const polishAdminLanguage = {
  ...pl,
  translations: {
    ...pl.translations,
    general: {
      ...pl.translations.general,
      createNew: 'Dodaj',
      createNewLabel: 'Dodaj {{label}}',
      email: 'Adres e-mail',
      emailAddress: 'Adres e-mail',
      noLabel: '<brak>',
      payloadSettings: 'Ustawienia panelu',
      searchBy: 'Szukaj według: {{label}}',
    },
    fields: {
      ...pl.translations.fields,
      addNew: 'Dodaj',
    },
  },
}

export default buildConfig({
  custom: {
    // Payload's permission booleans alone cannot distinguish all-records from own-records grants.
    adminSchemaCacheGrants: async (req: PayloadRequest) => {
      const roles = await getRequestRoles(req)
      const groupScoped = roles.some((role) =>
        role.permissions?.some((grant) => grant.readOwn || grant.updateOwn || grant.deleteOwn),
      )
      return {
        roles: [...roles].sort((a, b) => String(a.id).localeCompare(String(b.id))),
        groups: groupScoped ? (await getUserGroupIds(req)).sort((a, b) => a - b) : [],
      }
    },
  },
  admin: {
    components: {
      actions: ['/components/admin/UserMenu#UserMenu'],
      header: [
        '/components/admin/AdminNoticeBanner#AdminNoticeBanner',
        '/components/admin/PasswordAdminActions#PasswordStatusBanner',
      ],
      providers: ['/components/admin/DocumentSidebarToggle#DocumentSidebarToggle'],
      Nav: '/components/admin/AdminNav#AdminNav',
      graphics: {
        Logo: '/components/admin/AdminLogo#AdminLogo',
      },
      views: {
        createFirstUser: {
          Component: '/components/admin/PasswordViews#FirstPasswordView',
        },
        account: {
          Component: '/components/admin/AccountView#AccountView',
        },
        profile: {
          Component: '/components/admin/MemberProfileView#MemberProfileView',
          exact: true,
          path: '/profile',
        },
      },
    },
    dateFormat: 'd MMMM yyyy, HH:mm',
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(directoryName),
    },
    meta: {
      defaultOGImageType: 'off',
      description: adminDescription,
      icons: {
        apple: '/assets/apple-touch-icon.png',
        icon: '/assets/favicon-32.png',
      },
      openGraph: {
        description: adminDescription,
        siteName: 'Wrocławski Klub Fantastyki',
      },
      titleSuffix: '– Wrocławski Klub Fantastyki',
      twitter: {
        card: 'summary',
        description: adminDescription,
      },
    },
  },
  blocks: sharedContentBlocks,
  collections: [
    ContentListingItems,
    PageTemplates,
    ListingViews,
    Pages,
    Posts,
    Events,
    EventCycles,
    EventTypes,
    Topics,
    Tags,
    TagGroups,
    Media,
    MemberProfiles,
    UrlAliases,
    Locations,
    Partners,
    Users,
    UserGroups,
    Roles,
    ContentAuditLog,
    PasswordPolicyAudit,
  ],
  globals: [SiteSettings, Navigation, HomepageHero, HomepageSections, Footer, AdminNotice],
  bodyParser: {
    limits: { fieldSize: Math.ceil(memberProfilePhotoSizeLimit / 3) * 4 + 1024 * 1024 },
  },
  cors: [...trustedOrigins],
  csrf: [...trustedOrigins],
  editor: lexicalEditor({
    features: ({ defaultFeatures }) => [
      ...defaultFeatures.filter(({ key }) => key !== 'link'),
      LinkFeature({
        enabledCollections: [...richTextInternalLinkCollections],
        fields: ({ defaultFields }) => createRichTextLinkFields(defaultFields),
        internalDocToHref: resolveRichTextInternalLink,
      }),
    ],
  }),
  email: createEmailAdapter(),
  i18n: {
    fallbackLanguage: 'pl',
    supportedLanguages: { pl: polishAdminLanguage },
  },
  secret: getRequiredEnvironmentVariable('PAYLOAD_SECRET'),
  serverURL,
  upload: {
    responseOnLimit: `Plik jest za duży. Jeśli przesyłasz obraz, zmniejsz go lub udostępnij w archiwum ZIP do ${mediaZipMegabyteLimit} MB.`,
  },
  typescript: {
    outputFile: path.resolve(directoryName, 'payload-types.ts'),
  },
  db: postgresAdapter({
    blocksAsJSON: process.env.WKF_TEST_LEGACY_BLOCKS !== 'true',
    disableCreateDatabase: true,
    migrationDir: path.resolve(directoryName, '../migrations'),
    push: false,
    pool: {
      connectionString: getRequiredEnvironmentVariable('DATABASE_URL'),
      max: getEnvironmentInteger('DATABASE_POOL_MAX', 8),
    },
    ...(runProductionMigrations ? { prodMigrations: migrations } : {}),
  }),
  sharp,
  plugins: [
    contentHierarchyPlugin,
    ...createStoragePlugins(),
    adminListSearchPlugin,
    contentAuditPlugin,
  ],
}).then((config) => {
  // Payload appends merged authentication fields during sanitization.
  const userFields = config.collections.find(({ slug }) => slug === Users.slug)?.fields
  if (userFields) {
    const emailIndex = userFields.findIndex((field) => 'name' in field && field.name === 'email')
    const nameIndex = userFields.findIndex(
      (field) => 'name' in field && field.name === 'displayName',
    )
    if (emailIndex > nameIndex && nameIndex >= 0) {
      const [email] = userFields.splice(emailIndex, 1)
      userFields.splice(nameIndex + 1, 0, email)
    }
  }
  return config
})

function getTrustedOrigins(configuredServerURL: string | undefined): string[] {
  if (!configuredServerURL) {
    return []
  }

  const configuredURL = new URL(configuredServerURL)
  const origins = new Set([configuredURL.origin])
  const localHostnames = ['localhost', '127.0.0.1', '[::1]']

  if (localHostnames.includes(configuredURL.hostname)) {
    for (const hostname of localHostnames) {
      const localURL = new URL(configuredURL)
      localURL.hostname = hostname
      origins.add(localURL.origin)
    }
  }

  return [...origins]
}
