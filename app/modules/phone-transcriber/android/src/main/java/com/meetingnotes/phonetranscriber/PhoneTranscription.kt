package com.meetingnotes.phonetranscriber

import android.content.Context
import android.util.Log
import java.io.File
import java.util.concurrent.CancellationException
import kotlin.concurrent.thread

private class Job(val id: String) {
  @Volatile var status = "transcribing"
  @Volatile var progress = 0.0
  @Volatile var error: String? = null
  @Volatile var isCancelled = false
}

object PhoneTranscription {
  @Volatile private var job: Job? = null
  private var worker: Thread? = null

  val isRunning: Boolean get() = job?.status == "transcribing"

  @Synchronized
  fun start(context: Context, id: String, file: File, title: String) {
    if (job?.id == id && isRunning) return
    job?.isCancelled = true
    val previous = worker
    val next = Job(id)
    job = next
    val marker = File(context.noBackupFilesDir, "transcribing-$id")
    if (marker.exists()) {
      marker.delete()
      next.error = "The app closed before the transcript was finished"
      next.status = "failed"
      return
    }
    marker.createNewFile()
    TranscriptionService.start(context, title)
    worker = thread(name = "transcription") {
      previous?.join()
      try {
        val transcript = transcribe(context.assets, file, { next.isCancelled }) { next.progress = it }
        val partial = File(context.noBackupFilesDir, "transcript-$id.partial")
        if (next.isCancelled) throw CancellationException()
        partial.writeText(transcript)
        check(partial.renameTo(resultFile(context, id))) { "Could not save the transcript" }
        next.status = "done"
      } catch (error: CancellationException) {
        next.status = "failed"
      } catch (error: Throwable) {
        Log.e("PhoneTranscriber", "Transcription failed: ${error.javaClass.simpleName}")
        next.error = error.message ?: error.javaClass.simpleName
        next.status = "failed"
      } finally {
        marker.delete()
        TranscriptionService.stopWhenIdle()
      }
    }
  }

  private fun resultFile(context: Context, id: String) = File(context.noBackupFilesDir, "transcript-$id.json")

  @Synchronized
  fun read(context: Context, id: String): Map<String, Any?>? {
    val current = job?.takeIf { it.id == id }
    if (current != null) return mapOf("status" to current.status, "progress" to current.progress, "error" to (current.error ?: ""))
    return if (resultFile(context, id).exists()) mapOf("status" to "done", "progress" to 1.0) else null
  }

  fun result(context: Context, id: String): String = resultFile(context, id).readText()

  @Synchronized
  fun remove(context: Context, id: String) {
    job?.takeIf { it.id == id }?.let {
      it.isCancelled = true
      job = null
    }
    resultFile(context, id).delete()
    if (worker?.isAlive != true) File(context.noBackupFilesDir, "transcribing-$id").delete()
  }
}
