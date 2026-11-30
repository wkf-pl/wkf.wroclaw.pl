import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

const relationalBlockTests = [
  'tests/integration/*-migration.integration.spec.ts',
  'tests/integration/content-listing.integration.spec.ts',
]

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    projects: [
      {
        extends: true,
        test: {
          name: 'current-schema',
          include: ['tests/**/*.spec.{ts,tsx}'],
          exclude: [...configDefaults.exclude, ...relationalBlockTests],
        },
      },
      {
        extends: true,
        test: {
          name: 'relational-block-migrations',
          include: relationalBlockTests,
          env: { WKF_TEST_LEGACY_BLOCKS: 'true' },
        },
      },
    ],
  },
})
