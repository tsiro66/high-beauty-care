import { getImage } from "astro:assets";
import heroPosterSrc from "../assets/media/headspa-hero-poster.jpg";
import heroVerticalPosterSrc from "../assets/media/headspa-hero-vertical-poster.jpg";

/**
 * Optimized hero poster images, generated at build time.
 *
 * WebP (not AVIF): `poster=` must work on older iOS Safari. `poster` takes a
 * single URL (no srcset), hence the fixed widths — landscape only serves
 * tablet/desktop (1280 is plenty under the scrims), vertical matches common
 * phone widths.
 *
 * Shared by Hero.astro (poster attributes) and Base.astro (preload hints) so
 * the two URLs can never drift apart.
 */
export async function getHeroPosters() {
  const heroPoster = await getImage({
    src: heroPosterSrc,
    format: "webp",
    width: 1280,
    quality: 75,
  });
  const heroVerticalPoster = await getImage({
    src: heroVerticalPosterSrc,
    format: "webp",
    width: 828,
    quality: 75,
  });
  return { heroPoster, heroVerticalPoster };
}
