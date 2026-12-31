import type { ImageMetadata } from "astro";

const ROOT_FONT_SIZE = 16;
// The viewport width from which the root font size grows with the screen.
const FLUID_FROM = 1310;

/**
 * The `sizes` of an `object-cover` image in a card of fixed height. A landscape
 * image is drawn wider than a narrow card so it can fill the card's height.
 */
export function coverImageSizes(
  image: ImageMetadata,
  cardHeightInRem: number,
  cardWidths: { phone: string; tablet: string; desktop: string },
): string {
  const width = Math.ceil(
    (cardHeightInRem * ROOT_FONT_SIZE * image.width) / image.height,
  );
  const fluidWidth = Math.ceil((width / FLUID_FROM) * 100);
  const cover = (cardWidth: string) =>
    `max(${width}px, ${fluidWidth}vw, ${cardWidth})`;

  return [
    `(min-width: 1024px) ${cover(cardWidths.desktop)}`,
    `(min-width: 640px) ${cover(cardWidths.tablet)}`,
    `max(${width}px, ${cardWidths.phone})`,
  ].join(", ");
}
