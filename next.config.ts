import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const fileName = fileURLToPath(import.meta.url)
const directoryName = path.dirname(fileName)

const nextConfig: NextConfig = {
  allowedDevOrigins: ['localhost', '127.0.0.1', '[::1]'],
  distDir: process.env.NEXT_DIST_DIR || '.next',
  experimental: {
    globalNotFound: true,
    useTypeScriptCli: false,
  },
  poweredByHeader: false,
  output: 'standalone',
  redirects: () => [
    { source: '/category/:slug', destination: '/topic/:slug', permanent: true },
    {
      source: '/dokumenty/statut-wroclawskiego-klubu-fantastyki',
      destination: '/statut',
      permanent: true,
    },
    {
      source: '/dokumenty/statut-wroclawskiego-klubu-fantastyki/plik/7',
      destination: '/statut',
      permanent: true,
    },
    {
      source: '/dokumenty/polityka-prywatnosci',
      destination: '/polityka-prywatnosci',
      permanent: true,
    },
    {
      destination: 'https://wkf.wroclaw.pl/:path*',
      has: [
        {
          type: 'host',
          value: 'www.wkf.wroclaw.pl',
        },
      ],
      permanent: true,
      source: '/:path*',
    },
  ],
  typescript: {
    tsconfigPath: process.env.NEXT_TSCONFIG_PATH || 'tsconfig.json',
  },
  headers: () => [
    {
      headers: [
        {
          key: 'Access-Control-Allow-Headers',
          value:
            'Origin, X-Requested-With, Content-Type, Accept, Authorization, Content-Encoding, x-apollo-tracing, X-HTTP-Method-Override',
        },
      ],
      source: '/api/:path*',
    },
  ],
  images: {
    localPatterns: [
      {
        pathname: '/assets/**',
      },
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(directoryName),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
