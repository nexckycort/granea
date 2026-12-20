# Photo rendering verification

From the repository root, run `pnpm run check`. Run the repeatable software-rendering baseline and generate visual references with:

```sh
pnpm --filter @granea/mobile exec bun tests/tools/benchmark-photo-render.ts /path/to/output
```

The output includes PNG references of the preview and output at 12 MP and 4K, and a JSON report with first-render time, render-time p95, encode time, and process peak RSS. The preview runs the base editor and three layers. The large-image cases measure the allocation, raster fill, and PNG encoding baseline using a generated Skia source. The 48 MP case measures the rendering and encoding of its configured 4K output. It excludes source decoding and does not claim original-resolution 48 MP export.

For platform acceptance, run a release build on a representative low- or mid-range Android device and a supported physical iPhone. Use the same vertical and horizontal 12 MP and 48 MP source photos on both systems. Measure cold first preview, sustained slider input and presented frames, peak memory during editing and export, and elapsed time through JPEG encoding and save. Compare the export with the preview at the same crop. Record device, OS, build, selected effects, and output resolution for each run.

The software harness does not measure touch-to-photon latency, mobile frame rate, thermal limits, camera behavior, or device memory. Measure those separately before claiming a 60 Hz or 120 Hz result.
