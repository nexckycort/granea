# Film borders

Three layers surround a photo with film drawn at its real proportions: **Tira de 35 mm** (`film-135`), **Tira de 120** (`film-120`) and **Placa 4×5** (`film-4x5`). The older frames (`film-frame`, `instant-frame`, `frame-35`, `frame-120`, `frame-slide`, `frame-ccd`) paint over the edge of the photo. They keep their math because saved photos hold them.

[ADR 7](adr/0007-film-borders.md) explains why the photo shrinks inside its output instead of being covered or changing the canvas.

## Sizes

`apps/mobile/src/frames/film-geometry.ts` holds every number, in millimetres.

| Item | Value | Source |
| --- | --- | --- |
| 35 mm film width | 34.975 | [Perforation types, dimension A][perf]. [All about film borders][borders] gives 34.98 ± 0.03 for still film |
| KS-1870 hole | 2.794 across × 1.981 along, corners of 0.51 | [Perforation types, C, D and R][perf], [Film perforations][wiki-perf] |
| Pitch | 4.75 | [Perforation types, dimension B][perf] |
| Edge to hole | 2.01 | [Perforation types, dimension E][perf] |
| 35 mm frame | 36 × 24, eight holes and 38 mm per frame | [135 film][wiki-135] |
| Panoramic frame | 65 × 24 | [Film formats to scale][formats]. Fourteen holes per frame is the smallest whole number that fits. We found no maker's document for the advance |
| 120 film width | 61.5 | [ISO 732 allows 60.7 to 61.7][wiki-120] |
| 120 images | 56 × 42, 56 × 56, 56 × 67, 56 × 84 | [120 film][wiki-120]. The standard gives 41.5 for 6×4.5. For 6×7, sources go from 67 to 70 depending on the camera |
| 4×5 image | 120 × 95 | [Film formats to scale][formats] gives 96 × 120 as usable area, and photographers measure 95 × 120 to 96 × 121 |
| 4×5 sheet | 100 across, and the length that keeps the shape of the photo (126.3 for 120 × 95) | Derived. Real sheets are a little smaller than 4 × 5 inches (101.6 × 127). The 1.6 mm corner is an estimate |

[perf]: http://ljoyeux.free.fr/univ-lr/public_html/perf.html
[borders]: https://contactsheet.app/magazine/all-about-film-borders
[wiki-perf]: https://en.wikipedia.org/wiki/Film_perforations
[wiki-135]: https://en.wikipedia.org/wiki/135_film
[wiki-120]: https://en.wikipedia.org/wiki/120_film
[formats]: https://ausgeknipst.de/en/blogs/questions-and-answers/analoge-filmformate-vergleich

The size across the film is always exact. The length follows the crop of the photo, so a 16:9 photo on 35 mm is 42.7 mm long. Real proportions in both directions need the matching crop: 3:2 or 65:24 for 35 mm, 1:1 for 6×6, and 4:5 is close to 4×5.

## Orientation

The film runs along the long side of the photo. A vertical photo turns the whole strip, text included, a quarter turn clockwise. 6×4.5 is the exception, because that camera lays its long side across the film. Crops between the shapes of 6×7 and 6×9, such as 4:3, count as 6×4.5.

## Text and notches

The text is original to Granea: the name of the camera or the word the user writes, the frame number and arrows. No layer prints a brand. A 35 mm strip numbers every half frame, as film is numbered before anyone uses it.

`edge-font.ts` draws the letters as strokes. `edge-print.ts` stores the distance to the nearest stroke in a small texture, which the frame shader reads as a second input. Stamps draw their text on the canvas after every layer. Edge text has to stay below later layers and appear in every thumbnail at once, without loading a font. Preview, export and each export tile read the same texture.

The notches alternate wide and narrow, `-.-.-`, the Morse signal that starts a message. On 24 December 2026 that order was not in the Kodak, Ilford and Fuji tables of [Notch code](https://en.wikipedia.org/wiki/Notch_code). Those tables are not complete.

## Checking the look

`FRAMES_OUT=/some/folder bun test ./tests/tools/render-film-frames.ts`, from `apps/mobile`, draws the sample photos and a contact sheet.
