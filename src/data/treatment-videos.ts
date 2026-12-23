import { getImage } from "astro:assets";
import type { ImageMetadata } from "astro";
import type { Locale } from "./site";
import ringSrc from "../assets/media/headspa-ring.mp4";
import ringPosterSrc from "../assets/media/headspa-ring-poster.jpg";
import maskSrc from "../assets/media/headspa-mask.mp4";
import maskPosterSrc from "../assets/media/headspa-mask-poster.jpg";
import massageSrc from "../assets/media/headspa-massage.mp4";
import massagePosterSrc from "../assets/media/headspa-massage-poster.jpg";

/**
 * Short clips shown on a treatment page (TreatmentVideos.astro), in the
 * order of the ritual — one numbered chapter each. Keyed by treatment slug;
 * the same files serve both locales, only the title and caption are
 * translated.
 *
 * Sources: masters/treatments/*.mp4 → `pnpm videos` (H.264 CRF 27, 960 px
 * wide, no audio — see scripts/optimize-videos.sh). The posters are grabbed
 * from the middle of each clip and re-encoded to WebP here at build time.
 */
const clipSources: Record<string, ClipSource[]> = {
  "japanese-head-spa": [
    {
      src: ringSrc,
      poster: ringPosterSrc,
      title: { el: "Ο χρυσός δακτύλιος", en: "The gold ring" },
      label: {
        el: "Νερό που κυλάει στο τριχωτό μέσα από χρυσό δακτύλιο",
        en: "Water streaming over the scalp through the gold ring",
      },
    },
    {
      src: maskSrc,
      poster: maskPosterSrc,
      title: { el: "Μάσκα προσώπου", en: "Face mask" },
      label: {
        el: "Εφαρμογή μάσκας προσώπου με πινέλο",
        en: "Face mask applied with a brush",
      },
    },
    {
      src: massageSrc,
      poster: massagePosterSrc,
      title: { el: "Μασάζ κεφαλής", en: "Scalp massage" },
      label: {
        el: "Μασάζ κεφαλής και προσώπου",
        en: "Head and face massage",
      },
    },
  ],
};

type ClipSource = {
  src: string;
  poster: ImageMetadata;
  title: Record<Locale, string>;
  label: Record<Locale, string>;
};

export type TreatmentClip = {
  src: string;
  poster: { src: string; width: number; height: number };
  /** Chapter heading shown beside/below the clip. */
  title: string;
  /** One-line description of what the clip shows. */
  label: string;
};

/** Posters are extracted at the video's width (960 px): `poster=` takes one
 * URL, no srcset, so one size has to fit. */
const CLIP_WIDTH = 960;

export async function getTreatmentClips(slug: string, locale: Locale): Promise<TreatmentClip[]> {
  const sources = clipSources[slug] ?? [];
  return Promise.all(
    sources.map(async ({ src, poster, title, label }) => {
      const image = await getImage({ src: poster, format: "webp", width: CLIP_WIDTH, quality: 75 });
      // The poster JPEG is cut at the video's dimensions, so its intrinsic
      // size is also the <video> aspect-ratio hint.
      return {
        src,
        poster: { src: image.src, width: poster.width, height: poster.height },
        title: title[locale],
        label: label[locale],
      };
    }),
  );
}
