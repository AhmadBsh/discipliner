package expo.modules.livestatus

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LiveStatusModule : Module() {
  private val ctx
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("LiveStatus")

    /** times and prayerTimes: epoch ms. All lists have the same length; an empty title means widget refresh only. */
    Function("schedule") { times: List<Double>, titles: List<String>, nexts: List<String>, shorts: List<String>, prayers: List<String>, prayerTimes: List<Double> ->
      val items = times.indices.map { i ->
        val status = if (titles[i].isEmpty()) null else Status(titles[i], nexts[i], shorts[i], prayers[i], prayerTimes[i].toLong())
        times[i].toLong() to status
      }
      LiveStatus.schedule(ctx, items)
      LiveStatus.scheduleMinute(ctx)
    }

    Function("show") { title: String, next: String, nextShort: String, prayer: String, prayerAt: Double ->
      LiveStatus.show(ctx, Status(title, next, nextShort, prayer, prayerAt.toLong()))
      LiveStatus.scheduleMinute(ctx)
    }

    Function("clear") {
      LiveStatus.clear(ctx)
    }

    Function("refreshWidgets") {
      LiveStatus.refreshWidgets(ctx)
    }

    Function("takeFullRefresh") {
      LiveStatus.takeFullRefresh(ctx)
    }
  }
}
