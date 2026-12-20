# Photo motion

Open **Adjustments → Composition** and select **Wiggle** or **Parallax** before adding the second source.

- Wiggle alternates between two independent photographs. Capture the second from a slightly shifted position using the first photo as a translucent viewfinder guide, then use each source's framing controls and the still-position slider to align the pair. Transition softness controls how much the perspectives overlap.
- Parallax uses a local grayscale depth map registered to the original photo. Import it as the second image, then adjust direction and strength. The shader samples the original at depth-dependent offsets and reserves a margin to avoid gaps near the edges. Incorrect depth maps may still produce stretching near object boundaries.

Play motion to preview the loop. The still-position control sets the phase used for JPEG and PNG export. Projects preserve the source pair and motion settings. Choose **Export → Share GIF** to create a 12-frame loop at up to 640 pixels per side. The local Expo module encodes the rendered stills with Android’s bounded palette writer or Apple ImageIO. This export requires a fresh native build.

For device verification, compare two known perspectives and a grayscale depth ramp on both iOS and Android. Check preview playback, pause/resume after backgrounding, project reopening, and the selected still export. Verify orientation using vertical and horizontal originals.
