package com.meetingnotes.phonetranscriber

import android.app.ActivityManager
import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.StatFs
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.security.MessageDigest

private const val MODEL_FILE = "summary-model.gguf"
private const val PARTIAL_FILE = "$MODEL_FILE.download"
private const val DOWNLOAD_ID = "downloadId"
private const val NO_DOWNLOAD = -1L

class SummaryModelModule : Module() {
  private val context get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
  private val folder get() = context.getExternalFilesDir(null)
  private val downloads get() = context.getSystemService(DownloadManager::class.java)
  private val saved get() = context.getSharedPreferences("summary-model", Context.MODE_PRIVATE)

  override fun definition() = ModuleDefinition {
    Name("SummaryModel")

    Function("specs") {
      mapOf(
        "androidVersion" to Build.VERSION.SDK_INT,
        "chips" to Build.SUPPORTED_ABIS.toList(),
        "ramBytes" to runCatching {
          val memory = ActivityManager.MemoryInfo()
          context.getSystemService(ActivityManager::class.java).getMemoryInfo(memory)
          memory.totalMem.toDouble()
        }.getOrNull(),
        "freeBytes" to runCatching { StatFs(folder!!.path).availableBytes.toDouble() }.getOrNull(),
      )
    }

    Function("modelPath") { File(folder, MODEL_FILE).takeIf { it.exists() }?.path }

    Function("startDownload") { url: String, title: String ->
      removeDownload()
      val request = DownloadManager.Request(Uri.parse(url))
        .setTitle(title)
        .setAllowedOverMetered(false)
        .setAllowedOverRoaming(false)
        .setDestinationInExternalFilesDir(context, null, PARTIAL_FILE)
      saved.edit().putLong(DOWNLOAD_ID, downloads.enqueue(request)).commit()
    }

    Function("readDownload") { readDownload() }

    Function("removeDownload") { removeDownload() }

    AsyncFunction("finishDownload") { bytes: Double, sha256: String ->
      val partial = File(folder, PARTIAL_FILE)
      val isComplete = partial.length() == bytes.toLong() && hashOf(partial) == sha256
      val isSaved = isComplete && partial.renameTo(File(folder, MODEL_FILE))
      removeDownload()
      isSaved
    }

    Function("removeModel") {
      removeDownload()
      File(folder, MODEL_FILE).delete()
    }

    Function("startWork") { title: String ->
      SummaryWork.isRunning = true
      TranscriptionService.start(context, title)
    }

    Function("stopWork") {
      SummaryWork.isRunning = false
      TranscriptionService.stopWhenIdle()
    }
  }

  private fun removeDownload() {
    val id = saved.getLong(DOWNLOAD_ID, NO_DOWNLOAD)
    if (id != NO_DOWNLOAD) downloads.remove(id)
    saved.edit().remove(DOWNLOAD_ID).commit()
    File(folder, PARTIAL_FILE).delete()
  }

  private fun readDownload(): Map<String, Any>? {
    val id = saved.getLong(DOWNLOAD_ID, NO_DOWNLOAD)
    if (id == NO_DOWNLOAD) return null
    downloads.query(DownloadManager.Query().setFilterById(id)).use { row ->
      if (!row.moveToFirst()) return mapOf("status" to "failed", "reason" to 0, "bytes" to 0.0)
      fun number(column: String) = row.getLong(row.getColumnIndexOrThrow(column))
      val status = when (number(DownloadManager.COLUMN_STATUS).toInt()) {
        DownloadManager.STATUS_SUCCESSFUL -> "downloaded"
        DownloadManager.STATUS_FAILED -> "failed"
        DownloadManager.STATUS_RUNNING -> "running"
        else -> "waiting"
      }
      return mapOf(
        "status" to status,
        "reason" to number(DownloadManager.COLUMN_REASON).toInt(),
        "bytes" to number(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR).toDouble(),
      )
    }
  }

  private fun hashOf(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
      val buffer = ByteArray(1 shl 20)
      while (true) {
        val count = input.read(buffer)
        if (count < 0) break
        digest.update(buffer, 0, count)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }
}

object SummaryWork {
  @Volatile var isRunning = false
}
