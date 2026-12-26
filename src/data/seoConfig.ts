import { CREATOR_GUIDES } from './guidesData';

export const PRIMARY_PRODUCTION_ORIGIN = 'https://creator-x-eosin.vercel.app';
export const ADSENSE_PUBLISHER_ID = 'pub-4390078695601187';
export const ADSENSE_CLIENT_ID = `ca-${ADSENSE_PUBLISHER_ID}`;
export const ADS_TXT_RECORD = `google.com, ${ADSENSE_PUBLISHER_ID}, DIRECT, f08c47fec0942fa0\n`;

export interface SeoRouteMeta {
  title: string;
  description: string;
  canonicalPath?: string;
  noIndex?: boolean;
}

export interface SitemapEntry {
  path: string;
  lastmod: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

export const PUBLIC_SITEMAP_ENTRIES: SitemapEntry[] = [
  { path: '/', lastmod: '2026-12-26', changefreq: 'daily', priority: '1.0' },
  { path: '/community', lastmod: '2026-12-26', changefreq: 'daily', priority: '0.8' },
  { path: '/arena', lastmod: '2026-12-26', changefreq: 'daily', priority: '0.9' },
  { path: '/arena/epic-fail-arena', lastmod: '2026-12-26', changefreq: 'weekly', priority: '0.8' },
  { path: '/arena/creator-x-star-search', lastmod: '2026-12-26', changefreq: 'weekly', priority: '0.8' },
  { path: '/guides', lastmod: '2026-12-26', changefreq: 'weekly', priority: '0.9' },
  ...CREATOR_GUIDES.map((g) => ({
    path: `/guides/${g.slug}`,
    lastmod: '2026-12-26',
    changefreq: 'monthly' as const,
    priority: '0.8'
  })),
  { path: '/about', lastmod: '2026-12-26', changefreq: 'monthly', priority: '0.8' },
  { path: '/contact', lastmod: '2026-12-26', changefreq: 'monthly', priority: '0.7' },
  { path: '/privacy', lastmod: '2026-12-26', changefreq: 'monthly', priority: '0.6' },
  { path: '/terms', lastmod: '2026-12-26', changefreq: 'monthly', priority: '0.6' },
  { path: '/guidelines', lastmod: '2026-12-26', changefreq: 'monthly', priority: '0.7' },
  { path: '/copyright', lastmod: '2026-12-26', changefreq: 'monthly', priority: '0.6' },
  { path: '/reporting', lastmod: '2026-12-26', changefreq: 'monthly', priority: '0.6' },
  { path: '/cookies', lastmod: '2026-12-26', changefreq: 'monthly', priority: '0.6' }
];

export const ROBOTS_DISALLOW_PATHS: string[] = [
  '/api/',
  '/admin',
  '/login',
  '/signin',
  '/signup',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/auth',
  '/inbox',
  '/messages',
  '/chats',
  '/direct',
  '/dm',
  '/notifications',
  '/activity',
  '/create',
  '/upload',
  '/camera',
  '/profile',
  '/me',
  '/settings',
  '/account',
  '/privacy-settings',
  '/wallet',
  '/earnings',
  '/monetization',
  '/rewards',
  '/payouts',
  '/analytics',
  '/studio',
  '/creator-studio',
  '/dashboard',
  '/search',
  '/explore',
  '/mobile',
  '/creator-x-mobile',
  '/payment-success',
  '/payment-failed'
];

export const NOINDEX_SPA_ROUTES: string[] = [
  '/login',
  '/signin',
  '/signup',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/auth',
  '/auth/callback',
  '/auth/confirm',
  '/auth/verify',
  '/inbox',
  '/messages',
  '/chats',
  '/direct',
  '/dm',
  '/notifications',
  '/activity',
  '/create',
  '/upload',
  '/camera',
  '/profile',
  '/me',
  '/settings',
  '/settings/privacy',
  '/account',
  '/privacy-settings',
  '/wallet',
  '/earnings',
  '/monetization',
  '/rewards',
  '/payouts',
  '/analytics',
  '/studio',
  '/creator-studio',
  '/dashboard',
  '/admin',
  '/admin/mobile',
  '/mobile/admin',
  '/search',
  '/explore',
  '/mobile',
  '/creator-x-mobile',
  '/campaigns',
  '/brand-campaigns',
  '/payment-success',
  '/payment-failed'
];

export function buildRobotsTxt(origin: string = PRIMARY_PRODUCTION_ORIGIN): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const disallowLines = ROBOTS_DISALLOW_PATHS.map((p) => `Disallow: ${p}`).join('\n');
  return [
    'User-agent: Mediapartners-Google',
    'Allow: /',
    disallowLines,
    '',
    'User-agent: *',
    'Allow: /',
    disallowLines,
    '',
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    ''
  ].join('\n');
}

export function buildSitemapXml(origin: string = PRIMARY_PRODUCTION_ORIGIN): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const urlBlocks = PUBLIC_SITEMAP_ENTRIES.map(
    (entry) =>
      `  <url>\n    <loc>${cleanOrigin}${entry.path}</loc>\n    <lastmod>${entry.lastmod}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
  ).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlBlocks}\n</urlset>\n`;
}
