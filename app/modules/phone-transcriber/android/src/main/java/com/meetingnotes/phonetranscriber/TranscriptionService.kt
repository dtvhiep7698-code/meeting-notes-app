package com.meetingnotes.phonetranscriber

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

private const val CHANNEL = "transcription"
private const val NOTIFICATION_ID = 4786
private const val EXTRA_TITLE = "title"
private const val WAKE_LIMIT_MS = 6 * 60 * 60 * 1000L

class TranscriptionService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val title = intent?.getStringExtra(EXTRA_TITLE) ?: ""
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      getSystemService(NotificationManager::class.java)
        .createNotificationChannel(NotificationChannel(CHANNEL, title, NotificationManager.IMPORTANCE_LOW))
    }
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE)
    }
    val notification = NotificationCompat.Builder(this, CHANNEL)
      .setContentTitle(title)
      .setSmallIcon(applicationInfo.icon)
      .setContentIntent(open)
      .setOngoing(true)
      .setProgress(0, 0, true)
      .build()
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
    try {
      ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
    } catch (error: IllegalStateException) {
      Log.w("PhoneTranscriber", "Running without a foreground service", error)
      stopSelf()
      return START_NOT_STICKY
    }
    running = this
    if (wakeLock == null) {
      wakeLock = getSystemService(PowerManager::class.java)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "$packageName:transcription")
        .apply { acquire(WAKE_LIMIT_MS) }
    }
    if (!isNeeded) stopSelf()
    return START_NOT_STICKY
  }

  override fun onTimeout(startId: Int, fgsType: Int) = stopSelf()

  override fun onDestroy() {
    running = null
    wakeLock?.takeIf { it.isHeld }?.release()
    wakeLock = null
    super.onDestroy()
  }

  companion object {
    fun start(context: Context, title: String) {
      try {
        ContextCompat.startForegroundService(context, Intent(context, TranscriptionService::class.java).putExtra(EXTRA_TITLE, title))
      } catch (error: IllegalStateException) {
        Log.w("PhoneTranscriber", "Running without a foreground service", error)
      }
    }

    private var running: TranscriptionService? = null
    private val isNeeded get() = PhoneTranscription.isRunning || SummaryWork.isRunning

    fun stopWhenIdle() {
      Handler(Looper.getMainLooper()).post {
        if (!isNeeded) running?.stopSelf()
      }
    }
  }
}
