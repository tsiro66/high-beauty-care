# Deployment

Hosted on **Cloudflare Workers with static assets**. `pnpm build` produces:

- `dist/client/` — the prerendered site (all pages + hashed assets in
  `/_astro/`), plus a generated `_headers` file (see §1)
- `dist/server/` — the Worker (`entry.mjs` + chunks) and its `wrangler.json`

Every route is prerendered except `POST /api/contact` (the contact form, T16),
which runs on the Worker and sends email via Resend. Static assets are served
first; the Worker only executes for requests that match no asset — i.e. just
the API route and unknown URLs (which fall through to `404.html`).

The caching requirements below exist because the build hashes every generated
asset into `/_astro/` (e.g. `/_astro/studio-3.CTjFrHgD_Z21Lvwc.avif`). A
content change produces a new filename, and the old URL is never reused — but
that only pays off if the host serves those URLs as immutable. Everything
*outside* `/_astro/` (`*.html`, `og.jpg`, `favicon.ico`, `favicon.svg`,
`robots.txt`, `sitemap-*.xml`) is **unhashed** and must revalidate.

## 1. `/_astro/*` — cache forever

```
Cache-Control: public, max-age=31536000, immutable
```

Covers JS, CSS, woff2 fonts, images and the mp4/webm hero videos (all hashed).

The `@astrojs/cloudflare` adapter **generates this rule automatically** into
`dist/client/_headers` at build time; Workers static assets honour it. Don't
add a `public/_headers` with a broader `/*` (or `/*.html`) `Cache-Control`
rule on top — overlapping rules get joined into conflicting directives, and
browsers pick whichever they want. The single `/_astro/*` rule is all that's
needed: everything else stays at the platform default (no long browser TTL),
so HTML and other unhashed files revalidate.

## 2. HTML — always revalidate

HTML files are not hashed: a page's URL is the same before and after an edit.
If a CDN held HTML with a long TTL, content updates would stay invisible until
the cache expired. With the default above (no HTML rule) Cloudflare serves
them so they revalidate — nothing to configure.

## 3. Compression & 404 — automatic

Cloudflare compresses text types (HTML, CSS, JS, SVG) automatically and never
re-compresses `mp4`/`webm` (already compressed; re-compressing would break
range requests). Unknown URLs serve the built `404.html` with a 404 status.
Both behaviours verified via `astro preview`, which runs the built Worker.

## 4. Deploying

### First-time setup (Resend)

1. Resend → Domains → add `highbeautycare.gr`, then add the SPF/DKIM DNS
   records it shows (in the Cloudflare dashboard → DNS).
2. Resend → API Keys → create a key (Sending access is enough).

### Environment variables

Set in the Cloudflare dashboard (Worker → Settings → Variables and Secrets):

| Variable          | Value                                             | Type   |
| ----------------- | ------------------------------------------------- | ------ |
| `RESEND_API_KEY`  | key from Resend                                   | secret |
| `RESEND_FROM`     | `High Beauty Care <website@highbeautycare.gr>`    | text   |
| `CONTACT_TO`      | `hello@highbeautycare.gr`                         | text   |

The endpoint guards a missing key itself (500 + server-side log), so the site
deploys fine before these are set — the form just returns a generic error.

Locally, put them in `.dev.vars` (gitignored; see `.env.example` for docs).

### Option A — Cloudflare dashboard (Workers Builds)

Connect the Git repository to a Worker (Workers & Pages → Create → Workers →
Import a repository) with:

- Build command: `pnpm build`
- Deploy command: `cd dist/server && npx wrangler deploy`

Set `NODE_VERSION=22` (or newer) as a build environment variable if the build
image's default Node is older than the `engines` requirement (≥22.12).

### Option B — from your machine

```bash
pnpm build
npx wrangler login                      # once
npx wrangler deploy --config dist/server/wrangler.json
```

### DNS

Point `highbeautycare.gr` (and `www`, if used) at the Worker via the
dashboard's custom-domain flow — Cloudflare manages the TLS certificate.

## Verify after deploying

```bash
# immutable on hashed assets (pick any real file from dist/client/_astro/):
curl -sI https://highbeautycare.gr/_astro/<hashed-file>.css | grep -i cache-control
#   → Cache-Control: public, max-age=31536000, immutable

# unknown URL serves the custom 404 with 404 status:
curl -s -o /dev/null -w '%{http_code}\n' https://highbeautycare.gr/does-not-exist
#   → 404

# contact endpoint is alive (bad payload → 400, never 404/500):
curl -s -X POST https://highbeautycare.gr/api/contact \
  -H 'Content-Type: application/json' -d '{"name":""}' -w '\n%{http_code}\n'
#   → {"ok":false,"error":"invalid"}
#   → 400

# video not re-compressed (should be no Content-Encoding on mp4/webm):
curl -sI https://highbeautycare.gr/_astro/<hashed-file>.webm | grep -i content-encoding
#   → (no output)

# end-to-end: submit the form at /contact and confirm the email arrives at
# CONTACT_TO with the submitter's address as Reply-To.
```
