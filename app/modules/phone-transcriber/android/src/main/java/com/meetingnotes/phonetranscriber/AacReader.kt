package com.meetingnotes.phonetranscriber

import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import java.io.File

const val SAMPLE_RATE = 16000
private const val DEQUEUE_TIMEOUT_US = 10_000L

fun readSamples(file: File, onSamples: (samples: FloatArray, progress: Double) -> Unit) {
  val extractor = MediaExtractor()
  var codec: MediaCodec? = null
  try {
    extractor.setDataSource(file.path)
    val track = (0 until extractor.trackCount).firstOrNull {
      extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
    } ?: throw IllegalArgumentException("No audio in this file")
    extractor.selectTrack(track)
    val input = extractor.getTrackFormat(track)
    codec = MediaCodec.createDecoderByType(input.getString(MediaFormat.KEY_MIME)!!)
    codec.configure(input, null, null, 0)
    codec.start()

    val size = file.length().coerceAtLeast(1)
    val info = MediaCodec.BufferInfo()
    var bytesRead = 0L
    var channels = 1
    var isInputDone = false
    while (true) {
      if (!isInputDone) {
        val index = codec.dequeueInputBuffer(DEQUEUE_TIMEOUT_US)
        if (index >= 0) {
          val count = extractor.readSampleData(codec.getInputBuffer(index)!!, 0)
          if (count < 0) {
            codec.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            isInputDone = true
          } else {
            codec.queueInputBuffer(index, 0, count, extractor.sampleTime, 0)
            bytesRead += count
            extractor.advance()
          }
        }
      }
      val index = codec.dequeueOutputBuffer(info, DEQUEUE_TIMEOUT_US)
      if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        val output = codec.outputFormat
        channels = output.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        require(output.getInteger(MediaFormat.KEY_SAMPLE_RATE) == SAMPLE_RATE) { "Unsupported sample rate" }
        require(output.getInteger(MediaFormat.KEY_PCM_ENCODING, AudioFormat.ENCODING_PCM_16BIT) == AudioFormat.ENCODING_PCM_16BIT) { "Unsupported sample format" }
      } else if (index >= 0) {
        val buffer = codec.getOutputBuffer(index)!!
        buffer.position(info.offset).limit(info.offset + info.size)
        val shorts = buffer.order(java.nio.ByteOrder.nativeOrder()).asShortBuffer()
        val samples = FloatArray(shorts.remaining() / channels) { shorts.get(it * channels) / 32768f }
        codec.releaseOutputBuffer(index, false)
        if (samples.isNotEmpty()) onSamples(samples, bytesRead.toDouble() / size)
        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
      }
    }
  } finally {
    codec?.release()
    extractor.release()
  }
}
