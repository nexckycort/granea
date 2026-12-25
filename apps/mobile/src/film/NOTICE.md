# Notice

Film simulations from GlassMeter by Glass Works (glass-works.ai)

- Source: <https://github.com/TrondW/glassmeter-film-looks>
- License: [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)

The values in `stocks.ts` come from `profiles/film-stocks.json` in that repository and were adapted:

- Twelve films were chosen, with only the parameters Granea uses. They have original Granea names.
- Guacamaya 50 has less saturation, contrast and slope than the published film, because it turned skin orange.
- `film-table.ts` implements the published math again. It converts between sRGB and Display P3 and builds a table with 25 points per side.
- The grain strength was scaled for the grain of Granea. The strength of the halation was chosen by Granea, and its shader is original.

The authors of GlassMeter do not endorse Granea. The MIT license of Granea does not cover these values.

`tests/fixtures/film-vectors.json` and `tests/fixtures/film-cubes.json` hold a sample of `profiles/test-vectors.json` and `luts/cube-srgb-33`, under the same license and credit.
