// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import cloudflare from '@astrojs/cloudflare';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://highbeautycare.gr',
  // T16: the contact form posts to /api/contact, which runs on Cloudflare.
  // Every other route stays prerendered — only routes that opt out via
  // `export const prerender = false` execute on the Worker at request time.
  adapter: cloudflare({
    // Images are optimized at build time with sharp (as before) and served as
    // static assets; no Cloudflare Images binding is used at runtime.
    imageService: 'compile',
    // Prerender pages in a Node build environment (sharp etc.), not workerd.
    prerenderEnvironment: 'node'
  }),
  // No sessions are used — skips wiring the adapter's default KV driver.
  session: false,
  vite: {
    plugins: [tailwindcss()]
  },
  i18n: {
    defaultLocale: 'el',
    locales: ['el', 'en'],
    routing: {
      prefixDefaultLocale: false
    }
  },
  integrations: [sitemap({ i18n: { defaultLocale: 'el', locales: { el: 'el', en: 'en' } } })]
});
