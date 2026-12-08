# Provenance: sensei photos

Every raster in this folder, where it came from and what was done to it. All six are real photos
that ChessDojo already publishes. Nothing was generated, retouched or upscaled by a model.

All six are 800 x 1000 on the same dark ground, `#151515` (the page's raised surface), with the
eyes at about 40% of the height, so they read as one line-up.

| File               | Source                                                                                                                                                                                         | Treatment            |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `jesse.webp`       | `sensei-review/assets/senseis/jesse-photo.webp` on `feat/sensei-review-v3` (the site's own photo of GM Jesse Kraai, first used on `archive/sensei-review-page-v1`)                             | Reground, see below. |
| `kostya.webp`      | `sensei-review/assets/senseis/kostya-photo.webp` on `feat/sensei-review-v3` (the site's own photo of IM Kostya Kavutskiy)                                                                      | Reground, see below. |
| `david.webp`       | `sensei-review/assets/senseis/david-photo.webp` on `feat/sensei-review-v3` (the site's own photo of IM David Pruess)                                                                           | Reground, see below. |
| `friedel.webp`     | The cover of his workshop The Tactical Nimzo, `https://chess-dojo-images.s3.us-east-1.amazonaws.com/emails/july-live-classes/josh_nimzo.jpeg` (2752 x 1536), listed in `/class` `CLASS_COVERS` | Cut out, reground.   |
| `perelshteyn.webp` | The cover of his workshop The Accelerated Dragon, `https://chess-dojo-images.s3.us-east-1.amazonaws.com/live-classes/Accelerated_Dragon.webp` (1920 x 1080), listed in `/class` `CLASS_COVERS` | Cut out, reground.   |
| `tatev.webp`       | The cover of her workshop Attacking 101, `https://chess-dojo-images.s3.us-east-1.amazonaws.com/live-classes/attacking-101.webp` (2752 x 1536), listed in `/class` `CLASS_COVERS`               | Cut out, reground.   |

## Why the three workshop covers and not `class/assets/*.webp`

`class/assets/friedel.webp`, `perelshteyn.webp` and `tatev.webp` are 480 x 480 crops of ChessDojo's
workshop covers, each on its cover's own colour (teal, a poster with lettering, purple). Next to the
three photos from v3 they did not match in crop or in tone. The photos here are taken from the same
set of covers at full size:

- GM Eugene Perelshteyn and IM Tatev Abrahamyan: the same photographs as the `/class` crops.
- GM Josh Friedel: a different photograph from the `/class` crop. `/class` shows him at the board
  with a hand over his face (cover of Middlegame Decision Making). This is the frontal photo from
  his other two covers (The Tactical Nimzo, Checkmate Patterns), so that all six faces can be seen.

## The cut-out

1. Crop the cover to the person, above the name label and the title lettering.
2. Take an alpha matte from the photo with `rembg` 2.0.88 (`isnet-general-use` segmentation, then
   its alpha-matting pass). The matte is kept only within a few pixels of the model's own mask of
   the person, which removes faint leftovers of the cover's artwork. On Tatev's photo, blue is
   capped at green on the semi-transparent rim, to take the blue cover out of loose strands of hair.
3. Scale the cut-out to the head size of the v3 photos (Friedel 0.80, Perelshteyn 1.20, Tatev 0.80)
   and place it on `#11121B`, the ground of the v3 photos. Lanczos resampling, WebP quality 88.

Apart from that rim and the scaling, no pixel of a person was changed.

## The reground (ticket 18)

The tiles now sit on the page's raised surface, `#151515`, so all six photos were moved from
`#11121B` to that ground. The old ground is a flat colour, so no new matte was needed: each pixel
is shifted by the difference between the two grounds, weighted by how close it is to the old
ground. Ground pixels land exactly on `#151515`, pixels of the person are left as they are, and
the soft rim moves part of the way. The largest change to any pixel is (+4, +3, -6) out of 255.
WebP quality 90.

The scripts (`matte.py`, `compose.py`, `reground.py`) are kept with the project notes, outside
this repository.
