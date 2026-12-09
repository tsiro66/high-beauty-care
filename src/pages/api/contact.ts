import type { APIRoute } from "astro";
import { Resend } from "resend";
import { env } from "cloudflare:workers";
import { contact } from "../../data/contact";

/**
 * T16 — contact form endpoint. Runs on the Cloudflare Worker (see
 * astro.config.mjs); every other route stays prerendered.
 *
 * Environment (set in the Cloudflare dashboard → Workers → Settings →
 * Variables, or `.dev.vars` for local dev):
 *   RESEND_API_KEY  secret from the Resend dashboard (required)
 *   RESEND_FROM     e.g. "High Beauty Care <website@highbeautycare.gr>"
 *   CONTACT_TO      destination inbox (default: contact.email)
 */
export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (request.method !== "POST") {
    return json({ ok: false, error: "invalid" }, 405);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid" }, 400);
  }

  const str = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "");
  const name = str("name");
  const email = str("email");
  const phone = str("phone");
  const interest = str("interest");
  const message = str("message");
  const locale = str("locale") === "en" ? "en" : "el";

  // Honeypot: bots that fill every field trip this. Pretend success so they
  // can't tell the difference; humans never see the field.
  if (str("website") !== "") {
    return json({ ok: true }, 200);
  }

  if (!name || name.length > 100 || !email || email.length > 254 || !message || message.length > 5000 || phone.length > 40 || interest.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ ok: false, error: "invalid" }, 400);
  }

  if (isRateLimited(request)) {
    return json({ ok: false, error: "rate_limited" }, 429);
  }

  const apiKey = env.RESEND_API_KEY ?? import.meta.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("[contact] RESEND_API_KEY is not set (Cloudflare dashboard → Variables, or .dev.vars locally)");
    return json({ ok: false, error: "server" }, 500);
  }

  const from =
    env.RESEND_FROM ?? import.meta.env.RESEND_FROM ??
    "High Beauty Care <website@highbeautycare.gr>";
  const to = env.CONTACT_TO ?? import.meta.env.CONTACT_TO ?? contact.email;

  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from,
    to,
    replyTo: email,
    subject:
      locale === "en"
        ? `New website enquiry — ${name}`
        : `Νέο μήνυμα από το site — ${name}`,
    text: [
      `Όνομα: ${name}`,
      `Email: ${email}`,
      phone && `Τηλέφωνο: ${phone}`,
      interest && `Ενδιαφέρον: ${interest}`,
      `Γλώσσα σελίδας: ${locale === "en" ? "EN" : "EL"}`,
      "",
      message,
    ]
      .filter(Boolean)
      .join("\n"),
  });

  if (error) {
    console.error("[contact] Resend rejected the email:", error);
    return json({ ok: false, error: "server" }, 500);
  }

  return json({ ok: true }, 200);
};

function json(data: object, status: number) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Per-isolate sliding-window rate limit: 5 submissions per IP per 10 minutes.
 * Workers isolates are ephemeral and per-PoP, so this only stops casual
 * abuse/fat-fingering, not a determined attacker — Resend's own limits
 * (100/day on the free plan) are the real backstop. A KV/DO-based limiter
 * can be added later if spam becomes a problem.
 */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map<string, number[]>();

function isRateLimited(request: Request): boolean {
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}
