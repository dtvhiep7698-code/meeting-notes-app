package com.meetingnotes.phonetranscriber

import android.content.res.AssetManager
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineNemoEncDecCtcModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.CancellationException

private const val WINDOW = 512

fun transcribe(assets: AssetManager, file: File, isCancelled: () -> Boolean, onProgress: (Double) -> Unit): String {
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
    recognizer = OfflineRecognizer(
      assets,
      OfflineRecognizerConfig(
        modelConfig = OfflineModelConfig(
          nemo = OfflineNemoEncDecCtcModelConfig(model = "speech/model.int8.onnx"),
          tokens = "speech/tokens.txt",
          numThreads = threads,
        ),
      ),
    )
    val segments = JSONArray()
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
        if (text.isEmpty()) continue
        val startMs = speech.start.toLong() * 1000 / SAMPLE_RATE
        segments.put(
          JSONObject()
            .put("speaker", JSONObject.NULL)
            .put("startMs", startMs)
            .put("endMs", startMs + speech.samples.size * 1000L / SAMPLE_RATE)
            .put("text", text),
        )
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
    return JSONObject()
      .put("language", "en")
      .put("durationMs", total * 1000 / SAMPLE_RATE)
      .put("segments", segments)
      .toString()
  } finally {
    recognizer?.release()
    vad.release()
  }
}
