// ?no-inline: Vite would put the small files into the JS as data URLs, so every visit would download every size
import full141Avif from '@/assets/logo/spi-logo-full-141.avif?no-inline'
import full141Webp from '@/assets/logo/spi-logo-full-141.webp?no-inline'
import full282Avif from '@/assets/logo/spi-logo-full-282.avif?no-inline'
import full282Webp from '@/assets/logo/spi-logo-full-282.webp?no-inline'
import full423Avif from '@/assets/logo/spi-logo-full-423.avif?no-inline'
import full423Webp from '@/assets/logo/spi-logo-full-423.webp?no-inline'
import mark62Avif from '@/assets/logo/spi-logo-62.avif?no-inline'
import mark62Webp from '@/assets/logo/spi-logo-62.webp?no-inline'
import mark124Avif from '@/assets/logo/spi-logo-124.avif?no-inline'
import mark124Webp from '@/assets/logo/spi-logo-124.webp?no-inline'
import mark186Avif from '@/assets/logo/spi-logo-186.avif?no-inline'
import mark200Webp from '@/assets/logo/spi-logo-200.webp?no-inline'

/**
 * The SPI logo at a fixed CSS height, in AVIF with a WebP fallback. Each file is exactly 1x, 2x or 3x the width it has at
 * the largest height it is shown at (141px at 80px, 62px at 32px): a file even 1px narrower than 2x is skipped at 2x for
 * the 3x one.
 * `full` has the school's name under it (login, status pages); `mark` is the logo alone (sidebar). How the files were made
 * is in src/assets/README.md.
 */
const LOGOS = {
  full: {
    ratio: 478 / 272,
    avif: `${full141Avif} 141w, ${full282Avif} 282w, ${full423Avif} 423w`,
    webp: `${full141Webp} 141w, ${full282Webp} 282w, ${full423Webp} 423w`,
    src: full282Webp,
  },
  mark: {
    ratio: 200 / 104,
    avif: `${mark62Avif} 62w, ${mark124Avif} 124w, ${mark186Avif} 186w`,
    webp: `${mark62Webp} 62w, ${mark124Webp} 124w, ${mark200Webp} 200w`,
    src: mark124Webp,
  },
}

export function SpiLogo({ variant, height, alt, className }: { variant: keyof typeof LOGOS; height: number; alt: string; className?: string }) {
  const logo = LOGOS[variant]
  const width = Math.round(height * logo.ratio)
  const sizes = `${width}px`
  // display: contents keeps the <img> the flex item, so the caller's classes (shrink-0, a width) still apply. The <source>
  // would then be a flex item too and take a gap of its own, so it is hidden; it picks the file all the same.
  return (
    <picture className="contents">
      <source type="image/avif" srcSet={logo.avif} sizes={sizes} className="hidden" />
      <img src={logo.src} srcSet={logo.webp} sizes={sizes} width={width} height={height} alt={alt} className={className} />
    </picture>
  )
}
