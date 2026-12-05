# Deployment

This is a fully static Astro site: `pnpm build` writes the complete site to
`dist/` (97 pages + assets). **Deploy `dist/` as the web root** — there is no
server-side runtime, no adapter, no functions.

The requirements below exist because the build hashes every generated asset
into `/_astro/` (e.g. `/_astro/studio-3.CTjFrHgD_Z21Lvwc.avif`). A content
change produces a new filename, and the old URL is never reused — but that
only pays off if the host serves those URLs as immutable. Everything *outside*
`/_astro/` (`*.html`, `og.jpg`, `favicon.ico`, `favicon.svg`, `robots.txt`,
`sitemap-*.xml`) is **unhashed** and must revalidate.

## 1. `/_astro/*` — cache forever

```
Cache-Control: public, max-age=31536000, immutable
```

Covers JS, CSS, woff2 fonts, images and the mp4/webm hero videos (all hashed).

## 2. HTML — always revalidate

```
Cache-Control: public, max-age=0, must-revalidate
```

HTML files are not hashed: a page's URL is the same before and after an edit.
If a CDN holds HTML with a long TTL, content updates stay invisible until the
cache expires. (If your host supports it, a short `s-maxage` for the CDN with
revalidation on expiry is an equally valid alternative.)

Netlify and Cloudflare Pages already send `public, max-age=0, must-revalidate`
by default, so for those hosts no HTML rule is needed — don't add one
(see the `_headers` caution below).

## 3. Text compression

Enable gzip (or brotli — slightly better) for:

- `text/html`
- `text/css`
- `application/javascript`
- `image/svg+xml` (`favicon.svg`)

`woff2` is already compressed internally; brotli shaves off only a few
percent — harmless to include, never required. Adding the sitemap
`application/xml` is likewise optional.

**Never compress `mp4` / `webm`** — video is already compressed; re-compressing
wastes CPU and can break range requests (seeking in the hero loops).

Netlify and Cloudflare Pages compress automatically — nothing to configure.
For nginx, see the example below.

## 4. 404 page

`dist/404.html` must be served with a 404 status for unknown URLs.
Netlify and Cloudflare Pages do this automatically; nginx needs the
`error_page` directive shown below.

## Host examples — keep only the one for your host

### Netlify / Cloudflare Pages

When the host is decided, create `public/_headers` (Astro copies it to
`dist/_headers`, and both platforms read it automatically) containing:

```
# Content-hashed build output — safe to cache forever.
/_astro/*
  Cache-Control: public, max-age=31536000, immutable

# Optional: let the unhashed social preview image sit in caches for a day.
# /og.jpg
#   Cache-Control: public, max-age=86400
```

That single rule is all that's needed: everything else stays at the platform
default (`public, max-age=0, must-revalidate`).

**Caution — don't add a `/*` (or even `/*.html`) `Cache-Control` rule on top.**
Cloudflare Pages applies *every* matching rule and joins repeated headers with
a comma, so a `/*` rule would produce a single response header like
`Cache-Control: public, max-age=0, must-revalidate, public, max-age=31536000,
immutable` on `/_astro/*` URLs — conflicting directives, and browsers pick
whichever they want. Keep the patterns non-overlapping. (Cloudflare Pages
serves clean URLs like `/services/face/…/` without an `.html` suffix, so an
`/*.html` rule wouldn't cover pages anyway.)

### nginx

```nginx
# Excerpt — TLS/HTTP2 listener setup omitted.
server {
    server_name highbeautycare.gr;

    root /var/www/high-beauty-care/dist;   # dist/ is the site root

    error_page 404 /404.html;              # honour the built 404 page

    # Content-hashed build output — immutable, one year.
    location ^~ /_astro/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # Everything else is unhashed — always revalidate.
    # (add_header in a location replaces inherited add_header directives.)
    location / {
        add_header Cache-Control "public, max-age=0, must-revalidate";
        try_files $uri $uri/index.html =404;   # clean URLs → dir/index.html
    }

    # Compress text types only. text/html is always compressed by nginx
    # when gzip is on (it cannot be excluded). Images, video and woff2 are
    # already compressed — leave them alone.
    gzip on;
    gzip_vary on;
    gzip_comp_level 6;
    gzip_types text/css application/javascript image/svg+xml
               text/plain application/xml;
    # With ngx_brotli loaded, add: brotli on; + brotli_types <same list>;
}
```

## Verify after deploying

```bash
# immutable on hashed assets (pick any real file from dist/_astro/):
curl -sI https://highbeautycare.gr/_astro/<hashed-file>.css | grep -i cache-control
#   → Cache-Control: public, max-age=31536000, immutable

# HTML revalidates:
curl -sI https://highbeautycare.gr/ | grep -i cache-control
#   → Cache-Control: public, max-age=0, must-revalidate

# unknown URL serves the custom 404 with 404 status:
curl -s -o /dev/null -w '%{http_code}\n' https://highbeautycare.gr/does-not-exist
#   → 404

# video not re-compressed (should be no Content-Encoding on mp4/webm):
curl -sI https://highbeautycare.gr/_astro/<hashed-file>.webm | grep -i content-encoding
#   → (no output)
```
