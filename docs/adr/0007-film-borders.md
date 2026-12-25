# ADR 7: Film borders shrink the photo inside its output

## Context

The first frames painted a percentage of the photo and covered its edges. Film at real proportions needs a lot of room: on 35 mm the photo takes 24 of 34.975 mm.

A larger canvas would cover nothing, but `cropSize` decides the output for the export plan, thumbnails, collages, albums, the widget, masks and stamps. Changing its result only for some layers would have to be right in all of them.

## Decision

- The output keeps the ratio of the crop. The photo shrinks around the centre by a constant share, `photoShare(film)`, and film fills the rest. This gives the same picture as a canvas extended by the same factor on both sides.
- An export at original size grows by the inverse of that share, so the photo keeps its pixels. Growth stops at the export limit of the phone, 36 or 65 MP. Other sizes keep their long side.
- Film is a point layer that ends its pass. Layers below it are evaluated at their place on the photo, so vignettes, lights and grain follow the photo. New effects go below the film.
- Scaling around the centre does not depend on turns, mirrors or crops, so the viewfinder uses the same shader code over uncropped frames. It leaves the edge text out.
- Stamps and the signature are placed inside the photo with `filmShare` and `photoArea`.
- Tools that place something by touch, measure colors or find the horizon use `withoutFilm`.
- An export with film is SDR, like any export with layers. `gainMapEdit` needed no change.

## Consequences

Below the original size, the photo has fewer pixels than an export without film: 69 % of each side on 35 mm. A photo that reaches the export limit loses some detail.

Film sizes and text positions are part of saved photos once released. Changing them changes those photos.
