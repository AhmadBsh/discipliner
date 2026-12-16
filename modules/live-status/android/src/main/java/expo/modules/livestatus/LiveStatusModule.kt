package expo.modules.livestatus

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LiveStatusModule : Module() {
  private val ctx
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("LiveStatus")

    /** times: epoch ms; titles/bodies: same length, empty title = widget refresh only. */
    Function("schedule") { times: List<Double>, titles: List<String>, bodies: List<String> ->
      val items = times.indices.map { i ->
        val t = titles.getOrNull(i)?.takeIf { it.isNotEmpty() }
        Triple(times[i].toLong(), t, bodies.getOrNull(i))
      }
      LiveStatus.schedule(ctx, items)
    }

    Function("show") { title: String, body: String ->
      LiveStatus.show(ctx, title, body)
    }

    Function("clear") {
      LiveStatus.clear(ctx)
    }

    Function("refreshWidgets") {
      LiveStatus.refreshWidgets(ctx)
    }
  }
}
