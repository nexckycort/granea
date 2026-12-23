package cc.evuo.granea.encoder

import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaFormat
import android.media.MediaMuxer
import android.os.SystemClock
import java.io.File

private const val TILE = 512
private const val WAIT_US = 10_000L
private const val STALLED_MS = 15_000L

/**
 * Bit rate at full quality without constant quality, as a share of the uncompressed 4:2:0 image. That is
 * 1.5 bits per pixel. androidx.heifwriter allows twice as much, more than a JPEG of the same quality.
 */
private const val FULL_SHARE = 0.125

/**
 * HEVC looks like a JPEG of a higher quality value. Passing 95 unchanged gave a larger file than the JPEG
 * and gained less than 1 dB over 80.
 */
private const val QUALITY_SCALE = 0.8

/**
 * Writes HEIF photos with the HEVC encoder of the device. The photo is converted and encoded in tiles of
 * 512 px straight from the export buffer. androidx.heifwriter needs one or two more copies of the whole
 * photo, on the Java heap or as a texture, which does not fit phones with little memory at 36 MP.
 */
internal object HeifFile {
  val supported: Boolean by lazy { runCatching { encoder(TILE, TILE) != null }.getOrDefault(false) }

  private fun encoder(width: Int, height: Int): MediaCodecInfo? {
    val capable = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.filter { info ->
      val hevc = info.isEncoder && info.supportedTypes.any { it.equals(MediaFormat.MIMETYPE_VIDEO_HEVC, true) }
      hevc && capabilities(info).run {
        videoCapabilities?.isSizeSupported(width, height) == true &&
          MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible in colorFormats
      }
    }
    return capable.firstOrNull { constantQuality(capabilities(it)) } ?: capable.firstOrNull()
  }

  private fun capabilities(info: MediaCodecInfo) = info.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_HEVC)

  private fun constantQuality(capabilities: MediaCodecInfo.CodecCapabilities) =
    capabilities.encoderCapabilities?.isBitrateModeSupported(MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_CQ) == true

  fun write(pixels: Pixels, output: File, quality: Int) {
    // 4:2:0 color covers two pixels, and grids of an odd size are not valid.
    require(pixels.width % 2 == 0 && pixels.height % 2 == 0)
    val columns = (pixels.width + TILE - 1) / TILE
    val rows = (pixels.height + TILE - 1) / TILE
    val grid = columns * rows > 1
    val tileWidth = if (grid) TILE else pixels.width
    val tileHeight = if (grid) TILE else pixels.height
    val info = checkNotNull(encoder(tileWidth, tileHeight)) { "No HEVC encoder for $tileWidth x $tileHeight" }
    val codec = MediaCodec.createByCodecName(info.name)
    try {
      codec.configure(
        settings(capabilities(info), pixels, tileWidth, tileHeight, columns * rows, quality),
        null, null, MediaCodec.CONFIGURE_FLAG_ENCODE
      )
      val muxer = MediaMuxer(output.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_HEIF)
      try {
        codec.start()
        encode(codec, muxer, pixels, tileWidth, tileHeight, columns, rows)
        muxer.stop()
      } finally {
        muxer.release()
      }
    } finally {
      codec.release()
    }
  }

  private fun settings(
    capabilities: MediaCodecInfo.CodecCapabilities, pixels: Pixels, width: Int, height: Int, tiles: Int, quality: Int
  ) = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_HEVC, width, height).apply {
    setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
    // Every tile is decoded on its own.
    setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 0)
    setInteger(MediaFormat.KEY_FRAME_RATE, tiles)
    // Android has no constant for sRGB. The primaries of this standard are the closest to it with the BT.601
    // matrix that every HEIF decoder applies to full range pictures.
    setInteger(MediaFormat.KEY_COLOR_STANDARD, MediaFormat.COLOR_STANDARD_BT601_PAL)
    setInteger(MediaFormat.KEY_COLOR_RANGE, MediaFormat.COLOR_RANGE_FULL)
    setInteger(MediaFormat.KEY_COLOR_TRANSFER, MediaFormat.COLOR_TRANSFER_SDR_VIDEO)
    val encoder = checkNotNull(capabilities.encoderCapabilities)
    if (constantQuality(capabilities)) {
      val range = encoder.qualityRange
      setInteger(MediaFormat.KEY_BITRATE_MODE, MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_CQ)
      setInteger(MediaFormat.KEY_QUALITY, range.lower + ((range.upper - range.lower) * QUALITY_SCALE * quality / 100).toInt())
    } else {
      val constant = encoder.isBitrateModeSupported(MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_CBR)
      setInteger(
        MediaFormat.KEY_BITRATE_MODE,
        if (constant) MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_CBR
        else MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_VBR
      )
      val rates = checkNotNull(capabilities.videoCapabilities).bitrateRange
      val bits = pixels.width.toDouble() * pixels.height * 12 * FULL_SHARE * quality / 100
      setInteger(MediaFormat.KEY_BIT_RATE, rates.clamp(bits.toInt()))
    }
  }

  private fun encode(
    codec: MediaCodec, muxer: MediaMuxer, pixels: Pixels, width: Int, height: Int, columns: Int, rows: Int
  ) {
    val tiles = columns * rows
    val tile = YuvTile(width, height)
    val state = MediaCodec.BufferInfo()
    var queued = 0
    var written = 0
    var track = -1
    var progress = SystemClock.elapsedRealtime()
    while (written < tiles) {
      if (queued <= tiles) {
        val index = codec.dequeueInputBuffer(WAIT_US)
        if (index >= 0) {
          val time = 132 + queued * 1_000_000L / tiles
          if (queued < tiles) {
            val image = checkNotNull(codec.getInputImage(index))
            val (y, u, v) = image.planes.map(::plane)
            tile.fill(pixels, queued % columns * width, queued / columns * height, y, u, v)
            codec.queueInputBuffer(index, 0, checkNotNull(codec.getInputBuffer(index)).capacity(), time, 0)
          } else {
            codec.queueInputBuffer(index, 0, 0, time, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
          }
          queued++
          progress = SystemClock.elapsedRealtime()
        }
      }
      val index = codec.dequeueOutputBuffer(state, WAIT_US)
      if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        check(track < 0) { "The encoder changed its format" }
        track = muxer.addTrack(container(codec.outputFormat, pixels, columns, rows))
        muxer.start()
      } else if (index >= 0) {
        // The muxer takes the codec configuration from the format.
        if (state.size > 0 && state.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0) {
          check(track >= 0) { "The encoder reported no format" }
          val sample = MediaCodec.BufferInfo().apply { set(state.offset, state.size, 0, 0) }
          muxer.writeSampleData(track, checkNotNull(codec.getOutputBuffer(index)), sample)
          written++
        }
        codec.releaseOutputBuffer(index, false)
        check(written == tiles || state.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM == 0) { "Missing tiles" }
        progress = SystemClock.elapsedRealtime()
      }
      check(SystemClock.elapsedRealtime() - progress < STALLED_MS) { "The encoder stopped responding" }
    }
  }

  private fun plane(plane: Image.Plane) = Plane(plane.buffer, plane.rowStride, plane.pixelStride)

  private fun container(format: MediaFormat, pixels: Pixels, columns: Int, rows: Int) = format.apply {
    setString(MediaFormat.KEY_MIME, MediaFormat.MIMETYPE_IMAGE_ANDROID_HEIC)
    setInteger(MediaFormat.KEY_WIDTH, pixels.width)
    setInteger(MediaFormat.KEY_HEIGHT, pixels.height)
    setInteger(MediaFormat.KEY_IS_DEFAULT, 1)
    if (columns * rows > 1) {
      setInteger(MediaFormat.KEY_TILE_WIDTH, TILE)
      setInteger(MediaFormat.KEY_TILE_HEIGHT, TILE)
      setInteger(MediaFormat.KEY_GRID_COLUMNS, columns)
      setInteger(MediaFormat.KEY_GRID_ROWS, rows)
    }
  }
}
