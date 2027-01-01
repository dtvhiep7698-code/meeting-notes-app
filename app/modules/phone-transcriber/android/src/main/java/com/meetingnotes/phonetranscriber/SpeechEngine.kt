package com.meetingnotes.phonetranscriber

import android.content.res.AssetManager
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineNemoEncDecCtcModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineTransducerModelConfig
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.CancellationException

private const val WINDOW = 512
private const val VIETNAMESE = "speech-vi"

private class Speech(val startMs: Long, val endMs: Long, val text: String)

private class Recognition(val durationMs: Long, val speeches: List<Speech>)

private fun englishModel() = OfflineModelConfig(
  nemo = OfflineNemoEncDecCtcModelConfig(model = "speech/model.int8.onnx"),
  tokens = "speech/tokens.txt",
)

private fun vietnameseModel() = OfflineModelConfig(
  transducer = OfflineTransducerModelConfig(
    encoder = "$VIETNAMESE/encoder.int8.onnx",
    decoder = "$VIETNAMESE/decoder.onnx",
    joiner = "$VIETNAMESE/joiner.int8.onnx",
  ),
  tokens = "$VIETNAMESE/tokens.txt",
)

fun transcribe(assets: AssetManager, file: File, isCancelled: () -> Boolean, onProgress: (Double) -> Unit): String {
  val hasVietnamese = !assets.list(VIETNAMESE).isNullOrEmpty()
  val passes = if (hasVietnamese) 2 else 1
  val english = recognize(assets, englishModel(), file, isCancelled) { onProgress(it / passes) }
  val vietnamese = if (hasVietnamese) recognize(assets, vietnameseModel(), file, isCancelled) { onProgress((1 + it) / passes) } else null
  check(vietnamese == null || vietnamese.speeches.size == english.speeches.size) { "The two transcripts do not line up" }
  val segments = JSONArray()
  english.speeches.forEachIndexed { index, speech ->
    val vietnameseText = vietnamese?.speeches?.get(index)?.text
    if (speech.text.isEmpty() && vietnameseText.isNullOrEmpty()) return@forEachIndexed
    segments.put(
      JSONObject()
        .put("speaker", JSONObject.NULL)
        .put("startMs", speech.startMs)
        .put("endMs", speech.endMs)
        .put("text", speech.text)
        .putOpt("vietnamese", vietnameseText),
    )
  }
  return JSONObject()
    .put("language", "en")
    .put("durationMs", english.durationMs)
    .put("segments", segments)
    .toString()
}

private fun recognize(
  assets: AssetManager,
  model: OfflineModelConfig,
  file: File,
  isCancelled: () -> Boolean,
  onProgress: (Double) -> Unit,
): Recognition {
  val threads = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(1, 4)
  val vad = Vad(
    assets,
    VadModelConfig(
      sileroVadModelConfig = SileroVadModelConfig(
        model = "speech/silero_vad.onnx",
        threshold = 0.4f,
        minSilenceDuration = 0.4f,
        windowSize = WINDOW,
        maxSpeechDuration = 20f,
      ),
      sampleRate = SAMPLE_RATE,
    ),
  )
  var recognizer: OfflineRecognizer? = null
  try {
    recognizer = OfflineRecognizer(assets, OfflineRecognizerConfig(modelConfig = model.copy(numThreads = threads)))
    val speeches = mutableListOf<Speech>()
    val window = FloatArray(WINDOW)
    var filled = 0
    var total = 0L

    fun drain() {
      while (!vad.empty()) {
        if (isCancelled()) throw CancellationException()
        val speech = vad.front()
        vad.pop()
        val stream = recognizer.createStream()
        val text = try {
          stream.acceptWaveform(speech.samples, SAMPLE_RATE)
          recognizer.decode(stream)
          recognizer.getResult(stream).text.trim()
        } finally {
          stream.release()
        }
        val startMs = speech.start.toLong() * 1000 / SAMPLE_RATE
        speeches += Speech(startMs, startMs + speech.samples.size * 1000L / SAMPLE_RATE, text)
      }
    }

    readSamples(file) { samples, progress ->
      if (isCancelled()) throw CancellationException()
      total += samples.size
      for (sample in samples) {
        window[filled++] = sample
        if (filled == WINDOW) {
          vad.acceptWaveform(window)
          filled = 0
        }
      }
      drain()
      onProgress(progress)
    }
    if (filled > 0) vad.acceptWaveform(window.copyOf().also { it.fill(0f, filled) })
    vad.flush()
    drain()
    return Recognition(total * 1000 / SAMPLE_RATE, speeches)
  } finally {
    recognizer?.release()
    vad.release()
  }
}
