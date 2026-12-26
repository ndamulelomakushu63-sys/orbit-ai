import fs from 'node:fs';
import path from 'node:path';
import { CREATOR_GUIDES, GuideArticle, GuideTable, getRelatedGuides } from '../src/data/guidesData';
import { EDITORIAL_PAGES, EditorialPageDoc } from '../src/data/editorialPagesData';
import { INITIAL_ARENA_COMPETITIONS } from '../src/data/creatorxData';
import {
  PRIMARY_PRODUCTION_ORIGIN,
  NOINDEX_SPA_ROUTES,
  ADS_TXT_RECORD,
  buildRobotsTxt,
  buildSitemapXml
} from '../src/data/seoConfig';

const DIST_DIR = path.resolve(process.cwd(), 'dist');

interface PrerenderPage {
  routePath: string;
  outFile: string;
  title: string;
  description: string;
  bodyHtml: string;
  noIndex?: boolean;
  jsonLd?: Record<string, unknown>;
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function publicHeaderHtml(sectionLabel: string): string {
  return `
    <header style="border-bottom:1px solid #e5e5e5;padding-bottom:14px;margin-bottom:28px;">
      <p style="font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;margin:0 0 6px;">
        <a href="/" style="color:#0a0a0a;text-decoration:none;">CREATOR <span style="color:#dc2626;">X</span></a>
      </p>
      <p style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;color:#737373;margin:0;">${escapeHtml(sectionLabel)}</p>
    </header>
  `;
}

function publicFooterHtml(): string {
  return `
    <footer style="border-top:1px solid #e5e5e5;padding-top:20px;margin-top:44px;">
      <nav aria-label="Creator X Public Navigation" style="display:flex;flex-wrap:wrap;gap:14px;font-size:13px;">
        <a href="/" style="color:#171717;text-decoration:underline;">Home</a>
        <a href="/community" style="color:#171717;text-decoration:underline;">Community</a>
        <a href="/arena" style="color:#171717;text-decoration:underline;">Arena</a>
        <a href="/guides" style="color:#171717;text-decoration:underline;">Creator Handbook</a>
        <a href="/about" style="color:#171717;text-decoration:underline;">About</a>
        <a href="/contact" style="color:#171717;text-decoration:underline;">Contact</a>
        <a href="/privacy" style="color:#171717;text-decoration:underline;">Privacy Policy</a>
        <a href="/terms" style="color:#171717;text-decoration:underline;">Terms of Service</a>
        <a href="/guidelines" style="color:#171717;text-decoration:underline;">Community Guidelines</a>
        <a href="/copyright" style="color:#171717;text-decoration:underline;">Copyright &amp; IP</a>
        <a href="/reporting" style="color:#171717;text-decoration:underline;">Reporting &amp; Removal</a>
        <a href="/cookies" style="color:#171717;text-decoration:underline;">Cookie Policy</a>
      </nav>
      <p style="font-size:12px;color:#525252;margin:14px 0 0;">&copy; 2026 Creator X &bull; Republic of South Africa &bull; ndamulelomakushu63@gmail.com</p>
    </footer>
  `;
}

function wrapPage(sectionLabel: string, innerHtml: string): string {
  return `<main style="font-family:'Inter',system-ui,-apple-system,sans-serif;max-width:740px;margin:40px auto;padding:0 20px;color:#171717;line-height:1.72;background:#ffffff;">${publicHeaderHtml(sectionLabel)}${innerHtml}${publicFooterHtml()}</main>`;
}

function routePathToFile(routePath: string): string {
  const clean = routePath.split('?')[0].replace(/\/+$/, '') || '/';
  if (clean === '/') return 'index.html';
  return `${clean.slice(1)}.html`;
}

function renderTableHtml(table: GuideTable): string {
  const caption = table.caption
    ? `<caption style="text-align:left;font-size:12px;font-weight:600;color:#525252;padding:8px 12px;border-bottom:1px solid #e5e5e5;background:#fafafa;">${escapeHtml(table.caption)}</caption>`
    : '';
  const headers = table.headers
    .map(
      (h) =>
        `<th scope="col" style="text-align:left;padding:9px 12px;border-bottom:1px solid #e5e5e5;background:#fafafa;color:#0a0a0a;font-weight:600;">${escapeHtml(h)}</th>`
    )
    .join('');
  const rows = table.rows
    .map((row) => {
      const cells = row
        .map(
          (cell, cIdx) =>
            `<td style="padding:9px 12px;border-bottom:1px solid #efefef;vertical-align:top;color:${cIdx === 0 ? '#0a0a0a' : '#262626'};font-weight:${cIdx === 0 ? '500' : '400'};">${escapeHtml(cell)}</td>`
        )
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');
  return `<div style="overflow-x:auto;border:1px solid #e5e5e5;border-radius:8px;margin:18px 0;"><table style="width:100%;border-collapse:collapse;font-size:13.5px;line-height:1.55;">${caption}<thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function renderEditorialDocHtml(doc: EditorialPageDoc): string {
  const sectionsHtml = doc.sections
    .map((sec, idx) => {
      const border = idx > 0 ? 'border-top:1px solid #ececec;padding-top:24px;margin-top:28px;' : '';
      const paras = sec.paragraphs
        .map((p) => `<p style="font-size:15.5px;color:#171717;margin:0 0 14px;">${escapeHtml(p)}</p>`)
        .join('');
      const list = sec.listItems?.length
        ? `<ul style="padding-left:22px;margin:8px 0 14px;font-size:15px;color:#171717;">${sec.listItems
            .map((i) => `<li style="margin-bottom:6px;">${escapeHtml(i)}</li>`)
            .join('')}</ul>`
        : '';
      const ordered = sec.orderedItems?.length
        ? `<ol style="padding-left:22px;margin:8px 0 14px;font-size:15px;color:#171717;">${sec.orderedItems
            .map((i) => `<li style="margin-bottom:6px;">${escapeHtml(i)}</li>`)
            .join('')}</ol>`
        : '';
      const table = sec.table ? renderTableHtml(sec.table) : '';
      const note = sec.note
        ? `<aside style="border-left:2px solid #a3a3a3;padding:4px 0 4px 14px;margin:14px 0;font-size:14px;color:#404040;"><strong style="color:#0a0a0a;">${escapeHtml(sec.note.label)}:</strong> ${escapeHtml(sec.note.text)}</aside>`
        : '';
      return `<section style="${border}"><h2 style="font-size:21px;font-weight:600;letter-spacing:-0.015em;color:#0a0a0a;margin:0 0 10px;">${escapeHtml(sec.heading)}</h2>${paras}${list}${ordered}${table}${note}</section>`;
    })
    .join('');

  return wrapPage(
    doc.eyebrow,
    `<article>
      <header style="border-bottom:1px solid #e5e5e5;padding-bottom:20px;margin-bottom:26px;">
        <h1 style="font-size:30px;font-weight:600;letter-spacing:-0.02em;line-height:1.2;color:#0a0a0a;margin:0 0 10px;">${escapeHtml(doc.title)}</h1>
        <p style="font-size:16px;color:#404040;line-height:1.6;margin:0 0 8px;">${escapeHtml(doc.subtitle)}</p>
        <p style="font-size:12px;color:#737373;margin:0;">${escapeHtml(doc.updatedLine)}</p>
      </header>
      ${sectionsHtml}
    </article>`
  );
}

function renderGuideArticleHtml(guide: GuideArticle): string {
  const sectionsHtml = guide.sections
    .map((sec) => {
      const sub = sec.subheading
        ? `<h3 style="font-size:16px;font-weight:600;color:#171717;margin:0 0 8px;">${escapeHtml(sec.subheading)}</h3>`
        : '';
      const paragraphs = sec.paragraphs
        .map((p) => `<p style="font-size:15.5px;color:#171717;margin:0 0 14px;">${escapeHtml(p)}</p>`)
        .join('');
      const list = sec.listItems?.length
        ? `<ul style="padding-left:22px;margin:8px 0 14px;color:#171717;font-size:15px;">${sec.listItems
            .map((item) => `<li style="margin-bottom:6px;">${escapeHtml(item)}</li>`)
            .join('')}</ul>`
        : '';
      const ordered = sec.orderedItems?.length
        ? `<ol style="padding-left:22px;margin:8px 0 14px;color:#171717;font-size:15px;">${sec.orderedItems
            .map((item) => `<li style="margin-bottom:6px;">${escapeHtml(item)}</li>`)
            .join('')}</ol>`
        : '';
      const table = sec.table ? renderTableHtml(sec.table) : '';
      const callout = sec.callout
        ? `<aside style="border-left:2px solid ${sec.callout.type === 'warning' ? '#dc2626' : '#0a0a0a'};padding:4px 0 4px 14px;margin:14px 0;font-size:14.5px;color:#262626;"><strong style="color:#0a0a0a;">${escapeHtml(sec.callout.title)}:</strong> ${escapeHtml(sec.callout.content)}</aside>`
        : '';
      return `<section style="margin-bottom:28px;"><h2 style="font-size:21px;font-weight:600;letter-spacing:-0.015em;margin:0 0 10px;color:#0a0a0a;">${escapeHtml(sec.heading)}</h2>${sub}${paragraphs}${list}${ordered}${table}${callout}</section>`;
    })
    .join('');

  const takeaways = guide.keyTakeaways
    .map((k) => `<li style="margin-bottom:6px;">${escapeHtml(k)}</li>`)
    .join('');

  const disclaimer = guide.disclaimer
    ? `<p style="border-left:2px solid #d4d4d4;padding:4px 0 4px 14px;margin:22px 0 0;font-size:13px;color:#525252;"><strong style="color:#262626;">Note:</strong> ${escapeHtml(guide.disclaimer)}</p>`
    : '';

  const related = getRelatedGuides(guide, 3)
    .map(
      (r) =>
        `<li style="margin-bottom:10px;"><a href="/guides/${escapeHtml(r.slug)}" style="font-weight:600;color:#0a0a0a;text-decoration:underline;">${escapeHtml(r.title)}</a><br /><span style="font-size:12.5px;color:#525252;">${escapeHtml(r.category)} &bull; ${escapeHtml(r.readTime)}</span></li>`
    )
    .join('');

  return wrapPage(
    `Creator Handbook / ${guide.category}`,
    `<article>
      <p style="font-size:13px;margin:0 0 16px;"><a href="/guides" style="color:#525252;text-decoration:none;">&larr; All Creator Handbook Guides</a></p>
      <header style="border-bottom:1px solid #e5e5e5;padding-bottom:20px;margin-bottom:24px;">
        <h1 style="font-size:30px;font-weight:600;letter-spacing:-0.02em;margin:0 0 10px;line-height:1.2;color:#0a0a0a;">${escapeHtml(guide.title)}</h1>
        <p style="font-size:16px;color:#404040;line-height:1.6;margin:0 0 10px;">${escapeHtml(guide.subtitle)}</p>
        <p style="font-size:12px;color:#525252;margin:0;">${escapeHtml(guide.author.name)} (${escapeHtml(guide.author.role)}) &bull; Published ${escapeHtml(guide.publishedDate)}${guide.updatedDate !== guide.publishedDate ? ` &bull; Updated ${escapeHtml(guide.updatedDate)}` : ''} &bull; ${escapeHtml(guide.readTime)} &bull; ${guide.wordCount.toLocaleString()} words</p>
      </header>
      <p style="font-size:16px;color:#262626;border-bottom:1px solid #ececec;padding-bottom:20px;margin:0 0 26px;">${escapeHtml(guide.summary)}</p>
      ${sectionsHtml}
      <section style="border-top:1px solid #e5e5e5;padding-top:20px;margin-top:28px;">
        <h2 style="font-size:20px;font-weight:600;margin:0 0 10px;color:#0a0a0a;">Conclusion</h2>
        <p style="font-size:15.5px;color:#171717;margin:0;">${escapeHtml(guide.conclusion)}</p>
      </section>
      <section style="border-top:1px solid #ececec;padding-top:18px;margin-top:22px;">
        <h2 style="font-size:16px;font-weight:600;margin:0 0 8px;color:#0a0a0a;">Key Takeaways</h2>
        <ul style="padding-left:22px;margin:0;font-size:15px;color:#171717;">${takeaways}</ul>
      </section>
      ${disclaimer}
      <section style="border-top:1px solid #e5e5e5;padding-top:20px;margin-top:32px;">
        <h2 style="font-size:16px;font-weight:600;margin:0 0 10px;color:#0a0a0a;">Related Guides</h2>
        <ul style="padding-left:20px;margin:0;font-size:14.5px;">${related}</ul>
      </section>
    </article>`
  );
}

function buildPublicPages(): PrerenderPage[] {
  const guideLinksList = CREATOR_GUIDES.map(
    (g) =>
      `<li style="padding:14px 0;border-bottom:1px solid #ececec;list-style:none;">
        <p style="font-size:12px;color:#525252;margin:0 0 4px;">${escapeHtml(g.category)} &bull; ${escapeHtml(g.readTime)} &bull; ${g.wordCount.toLocaleString()} words &bull; Updated ${escapeHtml(g.updatedDate)}</p>
        <a href="/guides/${escapeHtml(g.slug)}" style="font-size:18px;font-weight:600;color:#0a0a0a;text-decoration:underline;">${escapeHtml(g.title)}</a>
        <p style="font-size:14.5px;color:#404040;margin:6px 0 0;line-height:1.6;">${escapeHtml(g.summary)}</p>
      </li>`
  ).join('');

  const competitionCards = INITIAL_ARENA_COMPETITIONS.map(
    (c) =>
      `<article style="border-bottom:1px solid #ececec;padding:16px 0;">
        <p style="font-size:11px;font-weight:600;text-transform:uppercase;color:#525252;margin:0 0 4px;">${escapeHtml(c.status)}</p>
        <h2 style="font-size:19px;font-weight:600;margin:0 0 6px;"><a href="/arena/${escapeHtml(c.slug)}" style="color:#0a0a0a;text-decoration:underline;">${escapeHtml(c.title)}</a></h2>
        <p style="font-size:14.5px;color:#404040;margin:0 0 6px;">${escapeHtml(c.subtitle)}</p>
        <p style="font-size:14px;color:#171717;margin:0;">${escapeHtml(c.description)}</p>
      </article>`
  ).join('');

  const editorialPageKeys: Array<EditorialPageDoc['slug']> = [
    'about',
    'privacy',
    'terms',
    'guidelines',
    'copyright',
    'reporting',
    'cookies'
  ];

  const editorialPages: PrerenderPage[] = editorialPageKeys.map((slug) => {
    const doc = EDITORIAL_PAGES[slug];
    return {
      routePath: `/${slug}`,
      outFile: routePathToFile(`/${slug}`),
      title: doc.metaTitle,
      description: doc.metaDescription,
      bodyHtml: renderEditorialDocHtml(doc)
    };
  });

  const pages: PrerenderPage[] = [
    {
      routePath: '/',
      outFile: 'index.html',
      title: 'Creator X | Short-Form Video Platform & Live Creator Arena',
      description:
        'Creator X is an independent short-form video creation, music discovery, and fair creator competition platform built in South Africa.',
      bodyHtml: wrapPage(
        'Creator X Platform',
        `<article>
          <h1 style="font-size:30px;font-weight:600;letter-spacing:-0.02em;line-height:1.2;color:#0a0a0a;margin:0 0 10px;">Short-Form Video Creation, Music Discovery &amp; Live Creator Arena</h1>
          <p style="font-size:16px;color:#404040;margin:0 0 24px;">Creator X is an independent digital media platform built in South Africa for creators, musicians, comedians, dancers, and audiences worldwide to publish original clips and compete transparently.</p>
          <section style="border-top:1px solid #ececec;padding-top:20px;margin-bottom:24px;">
            <h2 style="font-size:20px;font-weight:600;margin:0 0 8px;color:#0a0a0a;">How Creator X Works</h2>
            <p style="font-size:15px;color:#171717;margin:0 0 10px;">Creators can record directly in the browser studio or import videos and photos, apply aspect-ratio framing and visual adjustments, balance original microphone audio with approved backing music, and publish to Community discovery feeds or live Arena brackets.</p>
            <p style="font-size:15px;color:#171717;margin:0;">Public editorial guides, Arena guidelines, Community categories, and platform policies are openly readable without requiring an account.</p>
          </section>
          <section style="border-top:1px solid #ececec;padding-top:20px;margin-bottom:24px;">
            <h2 style="font-size:20px;font-weight:600;margin:0 0 8px;color:#0a0a0a;">Creator Handbook (${CREATOR_GUIDES.length} Original Guides)</h2>
            <ul style="padding:0;margin:0;">${guideLinksList}</ul>
          </section>
          <section style="border-top:1px solid #ececec;padding-top:20px;">
            <h2 style="font-size:20px;font-weight:600;margin:0 0 8px;color:#0a0a0a;">Arena Competitions</h2>
            ${competitionCards}
          </section>
        </article>`
      )
    },
    ...editorialPages,
    {
      routePath: '/contact',
      outFile: routePathToFile('/contact'),
      title: 'Contact Creator X | Support & Inquiries',
      description:
        'Reach the Creator X team for account assistance, Arena inquiries, copyright notices, safety reports, partnerships, or POPIA privacy requests.',
      bodyHtml: wrapPage(
        'Contact Creator X',
        `<article>
          <header style="border-bottom:1px solid #e5e5e5;padding-bottom:20px;margin-bottom:24px;">
            <h1 style="font-size:30px;font-weight:600;letter-spacing:-0.02em;line-height:1.2;color:#0a0a0a;margin:0 0 10px;">Get in touch with our team</h1>
            <p style="font-size:16px;color:#404040;margin:0;">Reach out for creator account help, Arena competition questions, partnership inquiries, copyright notices, content removal requests, or POPIA privacy requests.</p>
          </header>
          <section style="font-size:15px;color:#171717;line-height:1.7;">
            <p style="margin:0 0 10px;"><strong>Official Support, Privacy &amp; Legal Email:</strong> <a href="mailto:ndamulelomakushu63@gmail.com" style="color:#0a0a0a;text-decoration:underline;">ndamulelomakushu63@gmail.com</a></p>
            <p style="margin:0 0 10px;"><strong>Operating Jurisdiction:</strong> Republic of South Africa</p>
            <p style="margin:0 0 14px;"><strong>Target Response Window:</strong> 1 to 2 business days (24 hours for urgent safety or copyright notices; targets, not guaranteed SLAs).</p>
            <p style="margin:0;color:#404040;">Enable JavaScript in your browser to use the interactive contact ticket form, or email us directly.</p>
          </section>
        </article>`
      )
    },
    {
      routePath: '/guides',
      outFile: routePathToFile('/guides'),
      title: 'Creator Handbook & Studio Guides | Creator X',
      description:
        '15 original guides covering mobile video craft, audio rights, Arena fairness, audience growth, brand professionalism, analytics, monetization readiness, and privacy.',
      bodyHtml: wrapPage(
        'Creator Handbook',
        `<article>
          <header style="border-bottom:1px solid #e5e5e5;padding-bottom:20px;margin-bottom:12px;">
            <h1 style="font-size:30px;font-weight:600;letter-spacing:-0.02em;line-height:1.2;color:#0a0a0a;margin:0 0 10px;">Practical Guides for Independent Creators</h1>
            <p style="font-size:16px;color:#404040;margin:0;">${CREATOR_GUIDES.length} original guides written for Creator X filmmakers, musicians, comedians, and community builders.</p>
          </header>
          <ul style="padding:0;margin:0;">${guideLinksList}</ul>
        </article>`
      )
    },
    ...CREATOR_GUIDES.map((guide) => ({
      routePath: `/guides/${guide.slug}`,
      outFile: routePathToFile(`/guides/${guide.slug}`),
      title: `${guide.title} | Creator X Handbook`,
      description: guide.description,
      bodyHtml: renderGuideArticleHtml(guide),
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: guide.title,
        description: guide.description,
        articleSection: guide.category,
        wordCount: guide.wordCount,
        author: { '@type': 'Organization', name: guide.author.name },
        publisher: {
          '@type': 'Organization',
          name: 'Creator X',
          url: `${PRIMARY_PRODUCTION_ORIGIN}/`,
          logo: { '@type': 'ImageObject', url: `${PRIMARY_PRODUCTION_ORIGIN}/og-creatorx.svg` }
        },
        mainEntityOfPage: `${PRIMARY_PRODUCTION_ORIGIN}/guides/${guide.slug}`
      }
    })),
    {
      routePath: '/community',
      outFile: routePathToFile('/community'),
      title: 'Creator Community | Creator X',
      description: 'Explore comedy, music, dance, and talent creators across the Creator X community.',
      bodyHtml: wrapPage(
        'Creator Community',
        `<article>
          <h1 style="font-size:30px;font-weight:600;letter-spacing:-0.02em;margin:0 0 10px;color:#0a0a0a;">Creator X Community</h1>
          <p style="font-size:16px;color:#404040;margin:0 0 18px;">Explore emerging comedians, musicians, dancers, and original performers across Creator X without needing to create an account. The community directory reflects only real, publicly published profiles and videos.</p>
          <section style="margin-bottom:20px;">
            <h2 style="font-size:19px;font-weight:600;margin:0 0 8px;">Discovery Categories &amp; Search</h2>
            <p style="font-size:15px;color:#171717;margin:0;">Browse public community posts across Comedy, Music, Dance, and Talent, or search creators by display name and handle. Original creators retain attribution and sound credits across every share and profile link. When no public posts have been published yet in a category, Creator X displays an honest empty state instead of placeholder profiles or synthetic engagement.</p>
          </section>
          <section style="margin-bottom:20px;">
            <h2 style="font-size:19px;font-weight:600;margin:0 0 8px;">How Participation Works</h2>
            <p style="font-size:15px;color:#171717;margin:0;">Anyone can read guides, browse public profiles, and watch public videos as a guest. Following creators, liking posts, commenting, submitting Arena entries, and publishing original videos require a signed-in Creator X account so ownership, privacy settings, and moderation rules can be enforced fairly.</p>
          </section>
          <section style="margin-bottom:20px;">
            <h2 style="font-size:19px;font-weight:600;margin:0 0 8px;">Safety &amp; Community Standards</h2>
            <p style="font-size:15px;color:#171717;margin:0;">All public uploads must follow our originality, copyright, and respectful conduct rules. Visitors can report abusive, infringing, or misleading content directly from the platform or review our published policies before participating.</p>
          </section>
          <section>
            <h2 style="font-size:19px;font-weight:600;margin:0 0 8px;">Explore Further</h2>
            <ul style="padding-left:20px;font-size:15px;margin:0;">
              <li style="margin-bottom:6px;"><a href="/arena" style="color:#0a0a0a;text-decoration:underline;">Creator X Arena Competitions</a></li>
              <li style="margin-bottom:6px;"><a href="/guides" style="color:#0a0a0a;text-decoration:underline;">Creator Handbook (${CREATOR_GUIDES.length} Guides)</a></li>
              <li style="margin-bottom:6px;"><a href="/guidelines" style="color:#0a0a0a;text-decoration:underline;">Community Guidelines</a></li>
              <li style="margin-bottom:6px;"><a href="/reporting" style="color:#0a0a0a;text-decoration:underline;">Content Reporting &amp; Moderation</a></li>
              <li><a href="/about" style="color:#0a0a0a;text-decoration:underline;">About Creator X</a></li>
            </ul>
          </section>
        </article>`
      )
    },
    {
      routePath: '/arena',
      outFile: routePathToFile('/arena'),
      title: 'Arena Competitions & Leaderboards | Creator X',
      description:
        'Explore Creator X Arena competitions, published entry rules, and server-verified fair voting standards.',
      bodyHtml: wrapPage(
        'Creator X Arena',
        `<article>
          <h1 style="font-size:30px;font-weight:600;letter-spacing:-0.02em;margin:0 0 10px;color:#0a0a0a;">Creator X Arena Competitions</h1>
          <p style="font-size:16px;color:#404040;margin:0 0 20px;">Open short-form video competitions governed by published eligibility standards, clear deadlines, and server-verified one-vote-per-round integrity.</p>
          ${competitionCards}
        </article>`
      )
    },
    ...INITIAL_ARENA_COMPETITIONS.map((comp) => ({
      routePath: `/arena/${comp.slug}`,
      outFile: routePathToFile(`/arena/${comp.slug}`),
      title: `${comp.title} | Creator X Arena`,
      description: comp.subtitle || comp.description.slice(0, 155),
      noIndex: comp.status === 'upcoming',
      bodyHtml: wrapPage(
        `Creator X Arena / ${comp.status}`,
        `<article>
          <p style="font-size:13px;margin:0 0 14px;"><a href="/arena" style="color:#525252;text-decoration:none;">&larr; All Arena Competitions</a></p>
          <h1 style="font-size:30px;font-weight:600;letter-spacing:-0.02em;margin:0 0 8px;color:#0a0a0a;">${escapeHtml(comp.title)}</h1>
          <p style="font-size:16px;color:#404040;margin:0 0 18px;">${escapeHtml(comp.subtitle)}</p>
          <p style="font-size:15.5px;color:#171717;margin:0 0 22px;">${escapeHtml(comp.description)}</p>
          <section style="margin-bottom:20px;"><h2 style="font-size:19px;font-weight:600;margin:0 0 6px;">Eligibility</h2><p style="font-size:15px;margin:0;">${escapeHtml(comp.eligibility)}</p></section>
          <section style="margin-bottom:20px;"><h2 style="font-size:19px;font-weight:600;margin:0 0 6px;">Prizes</h2><p style="font-size:15px;margin:0 0 8px;">${escapeHtml(comp.prizePool)}</p><ul style="padding-left:20px;font-size:15px;margin:0;">${comp.prizeDetails
            .map((p) => `<li style="margin-bottom:4px;"><strong>${escapeHtml(p.place)}:</strong> ${escapeHtml(p.reward)} &mdash; ${escapeHtml(p.description)}</li>`)
            .join('')}</ul></section>
          <section style="margin-bottom:20px;"><h2 style="font-size:19px;font-weight:600;margin:0 0 6px;">Rules</h2><ol style="padding-left:20px;font-size:15px;margin:0;">${comp.rules
            .map((r) => `<li style="margin-bottom:4px;">${escapeHtml(r)}</li>`)
            .join('')}</ol></section>
          <section><h2 style="font-size:19px;font-weight:600;margin:0 0 6px;">How to Enter</h2><ol style="padding-left:20px;font-size:15px;margin:0;">${comp.entryInstructions
            .map((r) => `<li style="margin-bottom:4px;">${escapeHtml(r)}</li>`)
            .join('')}</ol></section>
        </article>`
      )
    }))
  ];

  return pages;
}

function buildNoIndexPages(): PrerenderPage[] {
  const describeNoIndex = (routePath: string): { title: string; description: string; heading: string } => {
    if (routePath.startsWith('/admin')) {
      return {
        title: 'Administration | Creator X',
        description: 'Protected Creator X administration console.',
        heading: 'Creator X Administration'
      };
    }
    if (
      routePath === '/login' ||
      routePath === '/signin' ||
      routePath === '/signup' ||
      routePath === '/register' ||
      routePath === '/forgot-password' ||
      routePath === '/reset-password' ||
      routePath.startsWith('/auth')
    ) {
      return {
        title: 'Sign In & Account Access | Creator X',
        description: 'Sign in or create a Creator X account.',
        heading: 'Creator X Account Access'
      };
    }
    if (
      routePath === '/inbox' ||
      routePath === '/messages' ||
      routePath === '/chats' ||
      routePath === '/direct' ||
      routePath === '/dm' ||
      routePath === '/notifications' ||
      routePath === '/activity'
    ) {
      return {
        title: 'Inbox & Direct Messages | Creator X',
        description: 'Private Creator X messaging and notifications.',
        heading: 'Inbox & Notifications'
      };
    }
    if (routePath === '/create' || routePath === '/upload' || routePath === '/camera') {
      return {
        title: 'Creator Studio | Creator X',
        description: 'Record or upload short-form videos on Creator X.',
        heading: 'Creator X Studio'
      };
    }
    if (routePath === '/search' || routePath === '/explore') {
      return {
        title: 'Search | Creator X',
        description: 'Search Creator X creators, videos, sounds, and competitions.',
        heading: 'Search Creator X'
      };
    }
    if (routePath === '/mobile' || routePath === '/creator-x-mobile') {
      return {
        title: 'Creator X Mobile | Prepaid Data & Airtime',
        description: 'South African prepaid mobile data and airtime top-ups on Creator X.',
        heading: 'Creator X Mobile'
      };
    }
    if (routePath === '/campaigns' || routePath === '/brand-campaigns') {
      return {
        title: 'Brand Campaigns | Creator X',
        description: 'Creator X brand campaign discovery and creator applications.',
        heading: 'Brand Campaigns'
      };
    }
    return {
      title: 'Account & Profile | Creator X',
      description: 'Manage your Creator X account, settings, and earnings.',
      heading: 'Creator X Account'
    };
  };

  return NOINDEX_SPA_ROUTES.map((routePath) => {
    const info = describeNoIndex(routePath);
    return {
      routePath,
      outFile: routePathToFile(routePath),
      title: info.title,
      description: info.description,
      noIndex: true,
      bodyHtml: wrapPage(
        'Creator X App',
        `<section>
          <h1 style="font-size:26px;font-weight:600;margin:0 0 10px;color:#0a0a0a;">${escapeHtml(info.heading)}</h1>
          <p style="font-size:15px;color:#404040;margin:0;">${escapeHtml(info.description)} Enable JavaScript to open this interactive section.</p>
        </section>`
      )
    };
  });
}

function renderHtml(template: string, page: PrerenderPage): string {
  const cleanPath = page.routePath.split('?')[0].replace(/\/+$/, '') || '/';
  const canonicalUrl = `${PRIMARY_PRODUCTION_ORIGIN}${cleanPath === '/' ? '/' : cleanPath}`;
  const robotsValue = page.noIndex ? 'noindex, nofollow' : 'index, follow';

  let html = template
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(page.title)}</title>`)
    .replace(
      /<meta name="description" content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${escapeHtml(page.description)}" />`
    )
    .replace(
      /<meta name="robots" content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${robotsValue}" />`
    )
    .replace(
      /<link rel="canonical" href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`
    )
    .replace(
      /<meta property="og:url" content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`
    )
    .replace(
      /<meta property="og:title" content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${escapeHtml(page.title)}" />`
    )
    .replace(
      /<meta property="og:description" content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${escapeHtml(page.description)}" />`
    )
    .replace(
      /<meta name="twitter:title" content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${escapeHtml(page.title)}" />`
    )
    .replace(
      /<meta name="twitter:description" content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${escapeHtml(page.description)}" />`
    );

  // Never ship unconditional adsbygoogle.js in static prerendered HTML
  html = html.replace(
    /\s*<script[^>]*pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js[^>]*>\s*<\/script>/gi,
    ''
  );

  if (page.jsonLd) {
    const ldTag = `    <script type="application/ld+json">${JSON.stringify(page.jsonLd)}</script>\n`;
    html = html.replace(/<\/head>/i, `${ldTag}  </head>`);
  }

  const markerPattern = /<!-- PRERENDER_ROOT_START -->[\s\S]*?<!-- PRERENDER_ROOT_END -->/;
  if (!markerPattern.test(html)) {
    throw new Error('Missing <!-- PRERENDER_ROOT_START --> / <!-- PRERENDER_ROOT_END --> markers in dist/index.html');
  }
  html = html.replace(
    markerPattern,
    `<!-- PRERENDER_ROOT_START -->\n      ${page.bodyHtml}\n      <!-- PRERENDER_ROOT_END -->`
  );

  return html;
}

function writeOut(relFile: string, content: string): void {
  const fullPath = path.join(DIST_DIR, relFile);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
}

function main() {
  const templatePath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(templatePath)) {
    throw new Error('dist/index.html not found. Run `vite build` before scripts/prerender.ts.');
  }
  const template = fs.readFileSync(templatePath, 'utf8');

  const allPages: PrerenderPage[] = [
    ...buildPublicPages(),
    ...buildNoIndexPages(),
    {
      routePath: '/creator-profile',
      outFile: 'creator-profile.html',
      title: 'Creator Profile | Creator X',
      description: 'Public creator profile view on Creator X.',
      noIndex: true,
      bodyHtml: wrapPage(
        'Creator Profile',
        `<section>
          <h1 style="font-size:26px;font-weight:600;margin:0 0 10px;color:#0a0a0a;">Creator Profile</h1>
          <p style="font-size:15px;color:#404040;margin:0;">Enable JavaScript to view this creator profile on Creator X.</p>
        </section>`
      )
    },
    {
      routePath: '/video-view',
      outFile: 'video-view.html',
      title: 'Watch Video | Creator X',
      description: 'Short-form video playback on Creator X.',
      noIndex: true,
      bodyHtml: wrapPage(
        'Creator X Video',
        `<section>
          <h1 style="font-size:26px;font-weight:600;margin:0 0 10px;color:#0a0a0a;">Watch on Creator X</h1>
          <p style="font-size:15px;color:#404040;margin:0;">Enable JavaScript to load this video on Creator X.</p>
        </section>`
      )
    },
    {
      routePath: '/404',
      outFile: '404.html',
      title: 'Page Not Found (404) | Creator X',
      description: 'The requested Creator X page could not be found.',
      noIndex: true,
      bodyHtml: wrapPage(
        'Error 404',
        `<section>
          <h1 style="font-size:30px;font-weight:600;letter-spacing:-0.02em;margin:0 0 10px;color:#0a0a0a;">Page not found (404)</h1>
          <p style="font-size:16px;color:#404040;margin:0 0 18px;">The page you requested does not exist on Creator X.</p>
          <p style="font-size:14.5px;margin:0;"><a href="/" style="color:#0a0a0a;text-decoration:underline;">Return to Home</a> &nbsp;|&nbsp; <a href="/guides" style="color:#0a0a0a;text-decoration:underline;">Browse Creator Handbook</a></p>
        </section>`
      )
    }
  ];

  for (const page of allPages) {
    writeOut(page.outFile, renderHtml(template, page));
  }

  writeOut('robots.txt', buildRobotsTxt(PRIMARY_PRODUCTION_ORIGIN));
  writeOut('sitemap.xml', buildSitemapXml(PRIMARY_PRODUCTION_ORIGIN));
  writeOut('ads.txt', ADS_TXT_RECORD);

  console.log(`[prerender] Generated ${allPages.length} HTML routes + robots.txt + sitemap.xml + ads.txt in dist/`);
}

main();
