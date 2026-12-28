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
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/** One status: what to do now, what is next, and the prayer to count down to. */
data class Status(val title: String, val next: String, val nextShort: String, val prayer: String, val prayerAt: Long) {
  /** "1:30h left for Dhuhr", or "45 min left for Dhuhr" in the last hour. Same rule as leftText in liveStatus.ts. */
  fun left(now: Long): String {
    val mins = Math.floorDiv(prayerAt - now + 59_999L, 60_000L)
    if (mins <= 0) return "Time for $prayer"
    val h = mins / 60
    val m = mins % 60
    val t = if (h > 0) "$h:${m.toString().padStart(2, '0')}h" else "$m min"
    return "$t left for $prayer"
  }

  fun putTo(i: Intent): Intent = i.putExtra("title", title).putExtra("next", next)
    .putExtra("nextShort", nextShort).putExtra("prayer", prayer).putExtra("prayerAt", prayerAt)

  companion object {
    fun from(i: Intent): Status? {
      val title = i.getStringExtra("title") ?: return null
      return Status(
        title, i.getStringExtra("next") ?: "", i.getStringExtra("nextShort") ?: "",
        i.getStringExtra("prayer") ?: "", i.getLongExtra("prayerAt", 0L),
      )
    }
  }
}

/** Shared helpers: redraw every home screen widget of this app, and show or clear the sticky status line. */
object LiveStatus {
  const val CHANNEL = "status"
  const val NOTIFICATION_ID = 4242
  const val MAX_ALARMS = 64
  const val ACTION_MINUTE = "expo.modules.livestatus.MINUTE"
  private const val PREFS = "live_status"
  private const val MINUTE_REQUEST = 6999
  private const val FULL_REFRESH_MS = 25 * 60_000L

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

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

  /** Show a status and remember it, so the minute tick can keep its countdown right. */
  fun show(ctx: Context, s: Status) {
    prefs(ctx).edit().putString("title", s.title).putString("next", s.next).putString("nextShort", s.nextShort)
      .putString("prayer", s.prayer).putLong("prayerAt", s.prayerAt).apply()
    post(ctx, s)
  }

  private fun saved(ctx: Context): Status? {
    val p = prefs(ctx)
    val title = p.getString("title", null) ?: return null
    return Status(
      title, p.getString("next", null) ?: "", p.getString("nextShort", null) ?: "",
      p.getString("prayer", null) ?: "", p.getLong("prayerAt", 0L),
    )
  }

  private fun post(ctx: Context, s: Status) {
    if (!canNotify(ctx)) return
    val left = s.left(System.currentTimeMillis())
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
      .setContentTitle(s.title)
      .setContentText("${s.nextShort} · $left")
      .setStyle(NotificationCompat.BigTextStyle().bigText("${s.next}\n$left"))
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
    prefs(ctx).edit().remove("title").apply()
    NotificationManagerCompat.from(ctx).cancel(NOTIFICATION_ID)
  }

  private fun hasWidgets(ctx: Context): Boolean {
    val mgr = AppWidgetManager.getInstance(ctx)
    return mgr.installedProviders.any { it.provider.packageName == ctx.packageName && mgr.getAppWidgetIds(it.provider).isNotEmpty() }
  }

  /**
   * Once a minute, while the phone is awake: keep the time left to the next prayer right.
   * RTC (not RTC_WAKEUP) never wakes a sleeping phone; a tick that was missed runs as soon as it wakes.
   */
  fun scheduleMinute(ctx: Context) {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val pi = PendingIntent.getBroadcast(
      ctx, MINUTE_REQUEST, Intent(ctx, LiveStatusReceiver::class.java).setAction(ACTION_MINUTE),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    if (saved(ctx) == null && !hasWidgets(ctx)) {
      am.cancel(pi)
      return
    }
    val at = (System.currentTimeMillis() / 60_000L + 1) * 60_000L
    val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
    try {
      if (exact) am.setExact(AlarmManager.RTC, at, pi) else am.set(AlarmManager.RTC, at, pi)
    } catch (_: SecurityException) {
      am.set(AlarmManager.RTC, at, pi)
    }
  }

  fun onMinute(ctx: Context) {
    // If the person swiped the notification away, leave it away until the next real change.
    val nm = ctx.getSystemService(NotificationManager::class.java)
    if (nm.activeNotifications.any { it.id == NOTIFICATION_ID }) saved(ctx)?.let { post(ctx, it) }
    if ((ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive) refreshWidgets(ctx)
    scheduleMinute(ctx)
  }

  /** A real change point passed: the next widget redraw should also sync and reschedule. */
  fun markFullRefresh(ctx: Context) {
    prefs(ctx).edit().putBoolean("full", true).apply()
  }

  /** True after a change point or about every half hour; false for a plain minute redraw. */
  fun takeFullRefresh(ctx: Context): Boolean {
    val p = prefs(ctx)
    val now = System.currentTimeMillis()
    val due = p.getBoolean("full", true) || now - p.getLong("lastFull", 0L) !in 0..FULL_REFRESH_MS
    if (due) p.edit().putBoolean("full", false).putLong("lastFull", now).apply()
    return due
  }

  private fun intent(ctx: Context, i: Int, s: Status?): PendingIntent {
    val it = Intent(ctx, LiveStatusReceiver::class.java).setAction("expo.modules.livestatus.TICK.$i")
    s?.putTo(it)
    return PendingIntent.getBroadcast(ctx, 7000 + i, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  /** Replace all pending ticks. Each tick redraws the widgets and, if it carries a status, updates the notification. */
  fun schedule(ctx: Context, items: List<Pair<Long, Status?>>) {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val prefs = prefs(ctx)
    val old = prefs.getInt("count", MAX_ALARMS)
    for (i in 0 until old) am.cancel(intent(ctx, i, null))
    val now = System.currentTimeMillis()
    val list = items.filter { it.first > now }.take(MAX_ALARMS)
    val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
    list.forEachIndexed { i, (at, status) ->
      val pi = intent(ctx, i, status)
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
    if (intent.action == LiveStatus.ACTION_MINUTE) {
      LiveStatus.onMinute(ctx)
      return
    }
    Status.from(intent)?.let { LiveStatus.show(ctx, it) }
    LiveStatus.markFullRefresh(ctx)
    LiveStatus.refreshWidgets(ctx)
    LiveStatus.scheduleMinute(ctx)
  }
}
