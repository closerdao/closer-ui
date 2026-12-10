// const extractedHostnameRegex = /^(?:https?:\/\/)?([^\/]+)/;
// const hostname = process.env.NEXT_PUBLIC_CDN_URL.match(extractedHostnameRegex)[1];

const withMDX = require('@next/mdx')({
  extension: /\.mdx?$/,
  options: {
    // If you use remark-gfm, you'll need to use next.config.mjs
    // as the package is ESM only
    // https://github.com/remarkjs/remark-gfm#install
    remarkPlugins: [],
    rehypePlugins: [],
    // If you use `MDXProvider`, uncomment the following line.
    // providerImportSource: "@mdx-js/react",
  },
});

const { posthogRewrites } = require('closer/next/posthogRewrites');
const {
  withCloserPostHogConfig,
} = require('closer/next/withCloserPostHogConfig');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // CI runs typecheck; repeating it here only burns Vercel build minutes.
  typescript: { ignoreBuildErrors: true },
  env: {
    NEXT_PUBLIC_VERCEL_ENV: process.env.VERCEL_ENV,
  },
  skipTrailingSlashRedirect: true,
  // Lets Server Components under app/ call next-intl's useTranslations; the Pages Router ignores it.
  turbopack: { resolveAlias: { 'next-intl/config': './app/i18n.ts' } },
  async rewrites() {
    return posthogRewrites();
  },
  experimental: {
    largePageDataBytes: 512 * 1024,
    optimizePackageImports: ['closer'],
  },
  async redirects() {
    return [
      {
        source: '/admin/manage-users',
        destination: '/dashboard/admin/manage-users',
        permanent: true,
      },
      {
        source: '/admin/config',
        destination: '/dashboard/admin/config',
        permanent: true,
      },
      {
        source: '/admin/rbac',
        destination: '/dashboard/admin/rbac',
        permanent: true,
      },
      {
        source: '/admin/learn',
        destination: '/dashboard/admin/learn',
        permanent: true,
      },
      {
        source: '/admin/emails',
        destination: '/dashboard/admin/emails',
        permanent: true,
      },
      {
        source: '/admin/emails/:slug',
        destination: '/dashboard/admin/emails/:slug',
        permanent: true,
      },
      {
        source: '/bookings/:slug([0-9a-fA-F]{24})',
        destination: '/stay/:slug',
        permanent: true,
      },
      {
        source:
          '/bookings/:slug([0-9a-fA-F]{24})/:step(food|questions|summary|confirmation|rules)',
        destination: '/stay/:slug',
        permanent: true,
      },
      {
        source: '/cohousing/application/:id/admin',
        destination: '/dashboard/cohousing/:id',
        permanent: true,
      },
      {
        source: '/cohousing/applications',
        destination: '/dashboard/cohousing',
        permanent: true,
      },
      {
        source: '/subscriptions/citizen/why',
        destination: '/citizenship/why',
        permanent: true,
      },
      {
        source: '/subscriptions/citizen/validation',
        destination: '/citizenship/validation',
        permanent: true,
      },
      {
        source: '/subscriptions/citizen/success',
        destination: '/citizenship/success',
        permanent: true,
      },
      {
        source: '/dashboard/token-sales',
        destination: '/dashboard/sales/financed',
        permanent: true,
      },
      {
        source: '/dashboard/token-sales/financed/:applicationId',
        destination: '/dashboard/sales/financed/:applicationId',
        permanent: true,
      },
    ];
  },
  // If set to true, there are some infinite loops occuring with our loadData
  // https://stackoverflow.com/questions/60618844/react-hooks-useeffect-is-called-twice-even-if-an-empty-array-is-used-as-an-ar
  i18n: {
    locales: ['en', 'pt'],
    defaultLocale: 'en',
  },
  reactStrictMode: false,
  transpilePackages: [
    'closer',
    '@reown/appkit',
    '@reown/appkit-adapter-ethers5',
    '@reown/appkit-common',
    '@reown/appkit-controllers',
    '@reown/appkit-pay',
    '@reown/appkit-polyfills',
    '@reown/appkit-scaffold-ui',
    '@reown/appkit-ui',
    '@reown/appkit-utils',
    '@reown/appkit-wallet',
    // ESM-only since uuid 12; listed so next/jest transforms it.
    'uuid',
  ],
  pageExtensions: ['ts', 'tsx', 'js', 'jsx', 'md', 'mdx'],
  images: {
    // Next 16 only serves qualities listed here; anything else is snapped to the nearest one.
    qualities: [75, 90],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*',
      },
    ],
  },
};

module.exports = withCloserPostHogConfig(withMDX(nextConfig));
