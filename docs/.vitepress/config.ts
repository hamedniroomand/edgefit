import { readFileSync } from 'node:fs';

import { defineConfig } from 'vitepress';
import type { DefaultTheme, HeadConfig } from 'vitepress';
import llmstxt from 'vitepress-plugin-llms';

import { icon } from './icons.ts';

const repository = 'https://github.com/hamedniroomand/edgefit';
const site = 'https://edgefit.kitdev.space';
const title = 'edgefit';
const { version } = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
) as { version: string };
const description =
  'A Node.js compatibility checker for Cloudflare Workers, Bun, Deno, Netlify and Vercel Edge. Check your code and every npm package it imports before you deploy.';

function link(name: string, text: string, path: string): DefaultTheme.SidebarItem {
  return { text: icon(name) + text, link: path };
}

export default defineConfig({
  title,
  description,
  lang: 'en-US',
  base: '/',
  cleanUrls: true,
  lastUpdated: true,

  // Roadmap specs live next to the site for maintainers and are not pages.

  sitemap: { hostname: site },

  transformHead({ assets, pageData }) {
    // The body and heading fonts load with the page, so text does not move when they arrive.
    const fonts = assets
      .filter(file =>
        /\/(?:jost-latin-wght|anybody-latin-standard)-normal\.[\w-]+\.woff2$/u.test(file),
      )
      .map((href): HeadConfig => [
        'link',
        { rel: 'preload', href, as: 'font', type: 'font/woff2', crossorigin: '' },
      ]);
    if (pageData.isNotFound === true) {
      return fonts;
    }
    // GitHub Pages also serves each page at its `.html` path. The canonical link names the sitemap URL.
    const path = pageData.relativePath.replace(/(^|\/)index\.md$/u, '$1').replace(/\.md$/u, '');
    const url = `${site}/${path}`;
    return [
      ...fonts,
      ['link', { rel: 'canonical', href: url }],
      ['meta', { property: 'og:url', content: url }],
    ];
  },

  vite: {
    // The pattern sheet in the hero prints the release it was drawn for.
    define: { __EDGEFIT_VERSION__: JSON.stringify(version) },
    plugins: [llmstxt({ baseUrl: site })],
  },

  head: [
    // Fonts are bundled from npm packages by the theme, so the site makes no font requests to other hosts.
    // When motion is allowed, the home page's word stays hidden until the hero moment starts.
    [
      'script',
      {},
      "matchMedia('(prefers-reduced-motion: reduce)').matches||(document.documentElement.classList.add('ef-intro'),setTimeout(function(){document.documentElement.classList.remove('ef-intro')},3000))",
    ],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${site}/icon.svg` }],
    ['link', { rel: 'apple-touch-icon', href: `${site}/apple-touch-icon.png` }],
    ['meta', { name: 'theme-color', content: '#1f6b4a' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: title }],
    [
      'meta',
      {
        property: 'og:title',
        content: 'edgefit · Node.js compatibility checker for edge runtimes',
      },
    ],
    ['meta', { property: 'og:description', content: description }],
    ['meta', { property: 'og:image', content: `${site}/og-image.png` }],
    ['meta', { property: 'og:image:width', content: '1200' }],
    ['meta', { property: 'og:image:height', content: '630' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    [
      'meta',
      {
        name: 'twitter:title',
        content: 'edgefit · Node.js compatibility checker for edge runtimes',
      },
    ],
    ['meta', { name: 'twitter:description', content: description }],
    ['meta', { name: 'twitter:image', content: `${site}/og-image.png` }],
    [
      'script',
      {
        defer: '',
        src: 'https://umami.niroomand.dev/script.js',
        'data-website-id': '37627c38-58b8-4fa1-9104-26ff6b4e211a',
        'data-domains': new URL(site).hostname,
      },
    ],
  ],

  markdown: {
    // Code sits on the same dark block in both colour schemes, like a chalk slate on the mat.
    theme: { light: 'github-dark', dark: 'github-dark' },
  },

  themeConfig: {
    logo: '/icon.svg',

    nav: [
      { text: 'Guide', link: '/guide/', activeMatch: '^/guide/' },
      { text: 'Targets', link: '/targets/', activeMatch: '^/targets/' },
      { text: 'Packages', link: '/packages/', activeMatch: '^/packages/' },
      { text: 'Reference', link: '/reference/cli', activeMatch: '^/reference/' },
      { text: 'Contributing', link: '/contributing/', activeMatch: '^/contributing/' },
    ],

    sidebar: {
      '/guide/': [
        {
          text: 'Introduction',
          items: [
            link('compass', 'What is edgefit?', '/guide/'),
            link('rocket', 'Getting started', '/guide/getting-started'),
            link('search', 'Reading findings', '/guide/findings'),
          ],
        },
        {
          text: 'Using edgefit',
          items: [
            link('settings', 'Configuration', '/guide/configuration'),
            link('columns-3', 'Comparing targets', '/guide/compare'),
            link('globe', 'Move from Deno Deploy to Workers', '/guide/move-from-deno-deploy'),
            link('layers', 'Framework build output', '/guide/built-output'),
            link('zap', 'Check after vite build', '/guide/vite'),
            link('git-pull-request', 'Pull request checks', '/guide/ci'),
            link('terminal', 'Use with a coding assistant', '/guide/assistants'),
          ],
        },
        {
          text: 'More',
          items: [
            link('shield-check', 'Status', '/guide/status'),
            link('package', "Check an npm package's compatibility", '/guide/packages'),
            link('triangle-alert', 'Limitations', '/guide/limitations'),
            link('circle-alert', 'FAQ', '/guide/faq'),
          ],
        },
      ],
      '/targets/': [
        {
          text: 'Targets',
          items: [
            link('database', 'How results are computed', '/targets/'),
            link('cloud', 'Cloudflare Workers Node.js compatibility', '/targets/workerd'),
            link('zap', 'Bun Node.js compatibility', '/targets/bun'),
            link('globe', 'Deno and Deno Deploy Node.js compatibility', '/targets/deno'),
            link('network', 'Netlify Edge Functions compatibility', '/targets/netlify-edge'),
            link('layers', 'Vercel Edge runtime compatibility', '/targets/vercel-edge'),
          ],
        },
      ],
      '/reference/': [
        {
          text: 'Reference',
          items: [
            link('terminal', 'CLI', '/reference/cli'),
            link('settings', 'Config options', '/reference/config'),
            link('git-pull-request', 'GitHub Action', '/reference/action'),
            link('file-json', 'JSON reports', '/reference/json'),
            link('braces', 'JavaScript API', '/reference/api'),
          ],
        },
      ],
      '/contributing/': [
        {
          text: 'Contributing',
          items: [
            link('folder-git-2', 'Development setup', '/contributing/'),
            link('network', 'Architecture', '/contributing/architecture'),
            link('flask-conical', 'Compatibility data', '/contributing/data'),
            link('lightbulb', 'Suggested fixes', '/contributing/suggestions'),
            link('search', 'Keeping the data current', '/contributing/maintenance'),
            link('rocket', 'Releasing', '/contributing/releasing'),
          ],
        },
      ],
    },

    outline: { level: [2, 3], label: 'On this page' },

    socialLinks: [
      { icon: 'github', link: repository },
      { icon: 'npm', link: 'https://www.npmjs.com/package/edgefit' },
    ],

    editLink: {
      pattern: `${repository}/edit/main/docs/:path`,
      text: 'Edit this page on GitHub',
    },

    search: { provider: 'local' },

    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2026-present Hamed Niroomand',
    },
  },
});
