import { contact } from "./contact";
import { getGoogleReviews } from "./reviews";
import type { Locale } from "./site";
import type { Category, Treatment } from "./types";

const SITE_URL = "https://highbeautycare.gr";
const BUSINESS_ID = `${SITE_URL}/#business`;

/**
 * LocalBusiness (BeautySalon) structured data — injected on every page by
 * `Base.astro`. The `aggregateRating` is included only when Google reviews
 * are available for the locale (build-time Places API fetch, 24h cache);
 * these are third-party Google reviews attributed via the visible Reviews
 * section on the site.
 */
export async function businessSchema(locale: Locale) {
  const reviews = await getGoogleReviews(locale);

  return {
    "@context": "https://schema.org",
    "@type": "BeautySalon",
    "@id": BUSINESS_ID,
    name: "High Beauty Care",
    url: `${SITE_URL}/`,
    telephone: contact.phoneDisplay,
    email: contact.email,
    image: `${SITE_URL}/og.jpg`,
    priceRange: "€€",
    address: {
      "@type": "PostalAddress",
      streetAddress: contact.street,
      addressLocality: "Νέα Ιωνία",
      postalCode: "142 31",
      addressRegion: "Αττική",
      addressCountry: "GR",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: 38.0401215,
      longitude: 23.751152,
    },
    sameAs: [contact.instagram],
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Tuesday", "Wednesday", "Thursday", "Friday"],
        opens: "10:00",
        closes: "20:00",
      },
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: "Saturday",
        opens: "09:00",
        closes: "17:00",
      },
    ],
    ...(reviews && {
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: reviews.rating,
        reviewCount: reviews.total,
      },
    }),
  };
}

/**
 * Service structured data for a single treatment page. The site lists no
 * prices, so no `Offer`/price block is ever fabricated.
 */
export function serviceSchema({
  locale: _locale,
  category,
  treatment,
  url,
}: {
  locale: Locale;
  category: Category;
  treatment: Treatment;
  /** Absolute canonical URL of the treatment page */
  url: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: treatment.title,
    description: treatment.tagline,
    serviceType: category.title,
    url,
    provider: { "@id": BUSINESS_ID },
    areaServed: "Nea Ionia, Attica, Greece",
  };
}

/** BreadcrumbList structured data; trail URLs must be absolute. */
export function breadcrumbSchema(
  locale: _locale,
  trail: { name: string; url: string }[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}
