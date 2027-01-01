package com.note.mobile

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import java.util.Calendar

/**
 * 每日回顾本地通知（M185-05）：AlarmManager 定点触发 → 先排下一天 → 发通知；点按带 note.route=review 进 #/review。
 * 开关 / 时刻 / 标题正文 / 渠道名由 Rust `schedule_review_reminder` 经 NoteStoragePlugin 写入 SharedPreferences。
 */
class ReviewReminderReceiver : BroadcastReceiver() {
  companion object {
    const val PREFS = "note_reminder"
    const val CHANNEL_ID = "note_review_reminder"
    const val ALARM_REQUEST = 1001
    const val TAP_REQUEST = 1002
    const val NOTIFICATION_ID = 2001

    fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** 下一次触发时刻（今天该时刻已过则顺延到明天），纯 Java 日历计算便于核对 */
    fun nextTriggerAt(hour: Int, minute: Int, now: Long = System.currentTimeMillis()): Long {
      val cal = Calendar.getInstance()
      cal.timeInMillis = now
      cal.set(Calendar.HOUR_OF_DAY, hour)
      cal.set(Calendar.MINUTE, minute)
      cal.set(Calendar.SECOND, 0)
      cal.set(Calendar.MILLISECOND, 0)
      if (cal.timeInMillis <= now) cal.add(Calendar.DAY_OF_YEAR, 1)
      return cal.timeInMillis
    }

    private fun alarmIntent(context: Context): PendingIntent {
      val intent = Intent(context, ReviewReminderReceiver::class.java).apply { action = "com.note.mobile.REVIEW_REMINDER" }
      return PendingIntent.getBroadcast(
        context,
        ALARM_REQUEST,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }

    fun schedule(context: Context, hour: Int, minute: Int) {
      val manager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
      manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextTriggerAt(hour, minute), alarmIntent(context))
    }

    fun cancel(context: Context) {
      val manager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
      manager.cancel(alarmIntent(context))
    }
  }

  override fun onReceive(context: Context, intent: Intent) {
    val prefs = prefs(context)
    if (!prefs.getBoolean("enabled", false)) return
    val hour = prefs.getInt("hour", 21)
    val minute = prefs.getInt("minute", 0)
    // 单次闹钟：先把下一天排上，即使这次通知被系统拦下也不丢后续提醒
    schedule(context, hour, minute)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return
    val title = prefs.getString("title", null)?.takeIf { it.isNotEmpty() } ?: return
    val body = prefs.getString("body", "") ?: ""
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val name = prefs.getString("channelName", null)?.takeIf { it.isNotEmpty() } ?: "每日回顾"
      manager.createNotificationChannel(NotificationChannel(CHANNEL_ID, name, NotificationManager.IMPORTANCE_DEFAULT))
    }
    val tap = Intent(context, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      putExtra(MainActivity.EXTRA_ROUTE, "review")
    }
    val tapIntent = PendingIntent.getActivity(
      context,
      TAP_REQUEST,
      tap,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_note_notification)
      .setContentTitle(title)
      .setContentText(body)
      .setContentIntent(tapIntent)
      .setAutoCancel(true)
      .build()
    manager.notify(NOTIFICATION_ID, notification)
  }
}
