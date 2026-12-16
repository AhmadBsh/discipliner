package expo.modules.livestatus

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/** Shared helpers: redraw every home screen widget of this app, and show or clear the sticky status line. */
object LiveStatus {
  const val CHANNEL = "status"
  const val NOTIFICATION_ID = 4242
  const val MAX_ALARMS = 64
  private const val PREFS = "live_status"

  fun refreshWidgets(ctx: Context) {
    val mgr = AppWidgetManager.getInstance(ctx)
    val providers = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      mgr.getInstalledProvidersForPackage(ctx.packageName, null)
    } else {
      mgr.installedProviders.filter { it.provider.packageName == ctx.packageName }
    }
    for (p in providers) {
      val ids = mgr.getAppWidgetIds(p.provider)
      if (ids.isEmpty()) continue
      val i = Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
        .setComponent(p.provider)
        .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
      ctx.sendBroadcast(i)
    }
  }

  private fun canNotify(ctx: Context): Boolean {
    if (Build.VERSION.SDK_INT >= 33 &&
      ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return false
    return NotificationManagerCompat.from(ctx).areNotificationsEnabled()
  }

  fun show(ctx: Context, title: String, body: String) {
    if (!canNotify(ctx)) return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = ctx.getSystemService(NotificationManager::class.java)
      if (nm.getNotificationChannel(CHANNEL) == null) {
        val ch = NotificationChannel(CHANNEL, "Status bar (Now and next)", NotificationManager.IMPORTANCE_LOW)
        ch.setShowBadge(false)
        ch.enableVibration(false)
        ch.setSound(null, null)
        nm.createNotificationChannel(ch)
      }
    }
    val launch = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)
    val open = launch?.let {
      PendingIntent.getActivity(ctx, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    val n = NotificationCompat.Builder(ctx, CHANNEL)
      .setSmallIcon(R.drawable.live_status_icon)
      .setColor(0xFFE4572E.toInt())
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setShowWhen(false)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_STATUS)
      .setContentIntent(open)
      .build()
    try {
      NotificationManagerCompat.from(ctx).notify(NOTIFICATION_ID, n)
    } catch (_: SecurityException) {
    }
  }

  fun clear(ctx: Context) {
    NotificationManagerCompat.from(ctx).cancel(NOTIFICATION_ID)
  }

  private fun intent(ctx: Context, i: Int, title: String?, body: String?): PendingIntent {
    val it = Intent(ctx, LiveStatusReceiver::class.java).setAction("expo.modules.livestatus.TICK.$i")
    if (title != null) it.putExtra("title", title).putExtra("body", body ?: "")
    return PendingIntent.getBroadcast(ctx, 7000 + i, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  /** Replace all pending ticks. Each tick redraws the widgets and, if it carries a title, updates the status line. */
  fun schedule(ctx: Context, items: List<Triple<Long, String?, String?>>) {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val old = prefs.getInt("count", MAX_ALARMS)
    for (i in 0 until old) am.cancel(intent(ctx, i, null, null))
    val now = System.currentTimeMillis()
    val list = items.filter { it.first > now }.take(MAX_ALARMS)
    val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
    list.forEachIndexed { i, (at, title, body) ->
      val pi = intent(ctx, i, title, body)
      try {
        if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
      } catch (_: SecurityException) {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
      }
    }
    prefs.edit().putInt("count", list.size).apply()
  }
}

class LiveStatusReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    val title = intent.getStringExtra("title")
    if (title != null) LiveStatus.show(ctx, title, intent.getStringExtra("body") ?: "")
    LiveStatus.refreshWidgets(ctx)
  }
}
