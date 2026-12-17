# Images and fonts

Every file here was made once by hand with the commands below and committed. The build does not convert anything, so these
tools are not project dependencies. On a Mac: `brew install webp libavif`, and a Python virtualenv with
`pip install fonttools brotli pillow`.

## Logos (`logo/`)

The only originals are the two WebP files from SPI's site: `public/spi-logo.webp` (200×104, also `logo/spi-logo-200.webp`)
and the full logo at 478×272, which is in git history (`git show 5f72b10:public/spi-logo-full.webp`). Both are lossy WebP
already. If SPI ever sends a PNG or SVG, remake everything from that.

`SpiLogo` (`src/components/spi-logo.tsx`) shows them at a fixed CSS height. Each file is 1x, 2x or 3x of the largest
height a logo is shown at: 80px for the full logo (login; the status pages show it at 56px and use the same files) and 32px
for the logo alone (sidebar). The name is the width in pixels, an exact multiple of the 1x width (141 and 62), because a
browser at 2x skips a file even 1px narrower than twice the `sizes` width and downloads the 3x file instead.

1. Decode: `dwebp spi-logo-full.webp -o full.png`.
2. Resize to each width with premultiplied alpha, so the transparent pixels' colour doesn't bleed into the white outline:

   ```python
   from PIL import Image
   im = Image.open('full.png').convert('RGBA')
   for w in (141, 282, 423):
       h = round(im.height * w / im.width)
       im.convert('RGBa').resize((w, h), Image.LANCZOS, reducing_gap=3.0).convert('RGBA').save(f'full-{w}.png')
   ```

   For the logo alone, the widths are 62, 124 and 186.
3. Encode:

   ```sh
   avifenc -q 60 --qalpha 85 -s 0 -d 8 -y 444 full-141.png spi-logo-full-141.avif
   cwebp -q 80 -alpha_q 90 -m 6 -sharp_yuv full-141.png -o spi-logo-full-141.webp
   ```

   The largest WebP of the logo alone is the original 200px file: a new one at 185px came out bigger.

Settings that were tried and turned down, measured on a test copy of the full logo at 422×240 (the shipped 3x file is
423×241, 17,139 bytes):

| Encoding | Bytes | Why not |
|---|---|---|
| WebP lossless | 86,236 | The lossy original's noise makes it huge |
| WebP lossless, 64-colour palette | 8,302 | Loses the grey shadow under the white outline |
| WebP lossless, 256-colour palette | 15,738 | Still loses part of the shadow |
| AVIF q70 | 21,571 | No visible gain over q60 |
| AVIF q60 (used) | 17,472 | |

`public/spi-logo.avif` is a copy of `logo/spi-logo-186.avif` for `public/privasi.html`, which Vite doesn't process.

## Icons (`public/favicon.png`, `public/apple-touch-icon.png`)

They stay PNG, since iOS needs a PNG for the home screen icon. They were recompressed losslessly with
`pyoxipng` (`oxipng.optimize(path, level=6, strip=oxipng.StripChunks.safe())`). The pixels are unchanged.

## Font (`fonts/`)

Geist, under the SIL Open Font License (`fonts/OFL.txt`; it names no Reserved Font Name). The files come from
`@fontsource-variable/geist` 5.3.0 (`npm pack @fontsource-variable/geist@5.3.0`), one per unicode range. The weight axis is
cut from 100-900 to 400-700, the weights the app uses: `font-normal`, `font-medium`, `font-semibold`, and `<b>` at 700.
Every glyph and OpenType feature stays, `tnum` included, which the tables use.

```sh
fonttools varLib.instancer geist-latin-wght-normal.woff2 wght=400:700 -o latin.ttf
pyftsubset latin.ttf --unicodes='*' --layout-features='*' --no-glyph-names --flavor=woff2 \
  --output-file=geist-latin-wght400-700.woff2
```

The same two commands make `latin-ext`, `cyrillic`, `cyrillic-ext` and `vietnamese`. `fonts/geist.css` gives each file
fontsource's unicode-range, so a page in Bahasa Indonesia downloads only the latin file. A weight outside the range shows at the
nearest end: `<b>` inside `font-semibold` text asks for 900 and gets 700. Before you use `font-light`, `font-extrabold` or
`font-black`, widen the range and remake the files.
