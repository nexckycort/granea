# Camera, roll and collage regressions

Use an isolated Spanish QA library and synthetic or consented photos only.

- On iOS with a front camera without flash, note the brightness. Take a selfie with screen flash. Verify the white overlay, the saved photo and restoration of brightness. With a QA build that rejects the initial brightness read, verify the overlay and capture still work and brightness never changes.
- On Android take a 4:3 photo. Open Recortar, choose 1:1, reselect 4:3 and reopen the saved photo. In Laboratorio → Cuarto oscuro → Dividido, drag the divider diagonally on a short screen. It must track the finger without scrolling the sheet.
- Edit eyes and makeup on a portrait. Return to the roll and compare its cover with the edited thumbnail. Both must show the same retouching. Switch to Cámara and back while idle. During capture, Android Back must leave the viewfinder open until storage completes.
- Open a QA project with 999 pages. Replace a single page with Panorámica. At 1000 pages, try replacing another page with Panorámica. Expect a limit notice. Reopen and confirm 1000 pages and the previous layout. Check that a one-page replacement still saves.
- Use a synthetic image with contrasting left and right edges. Brush an object and a hair selection against both margins. Compare the preview and the saved copy at high zoom for spurious seams across opposite edges.
- On Android import two synthetic Bayer DNG files with default crops of 1 × 8 and 8 × 1. Expect unsupported format and no added photo. A valid 8 × 8 crop must import.
- On the landing page choose a slow local image and immediately choose a smaller valid one. Repeat with an invalid first file. The latest preview and local-only message must remain visible after the earlier request finishes.
