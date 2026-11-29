package expo.modules.dynamiccolors

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Petits outils natifs pour les widgets :
 * - couleurs « Material You » du téléphone (coloris « Couleurs du fond d'écran ») ; avant Android 12 : rien ;
 * - diagnostic : relire le journal Android de l'app (logcat, seulement les lignes de Dream Map) et demander aux
 *   widgets posés de se mettre à jour exactement comme le fait le téléphone (même chemin que la pose d'un widget).
 */
class DynamicColorsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DynamicColors")

    Function("getColors") { ->
      readColors()
    }

    Function("readLogs") { lines: Int ->
      readLogcat(lines)
    }

    Function("pokeWidgets") { ->
      sendUpdateBroadcasts()
    }
  }

  private fun context(): Context? = appContext.reactContext

  private fun readColors(): Map<String, String>? {
    val context = context() ?: return null
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return null
    val ids = mapOf(
      "accent1_200" to android.R.color.system_accent1_200,
      "accent1_600" to android.R.color.system_accent1_600,
      "accent1_800" to android.R.color.system_accent1_800,
      "neutral1_100" to android.R.color.system_neutral1_100,
      "neutral1_900" to android.R.color.system_neutral1_900,
      "neutral2_100" to android.R.color.system_neutral2_100,
      "neutral2_200" to android.R.color.system_neutral2_200,
      "neutral2_700" to android.R.color.system_neutral2_700,
      "neutral2_800" to android.R.color.system_neutral2_800
    )
    return ids.mapValues { (_, id) -> String.format("#%06x", context.getColor(id) and 0xffffff) }
  }

  private fun readLogcat(lines: Int): String {
    return try {
      val process = Runtime.getRuntime().exec(arrayOf("logcat", "-d", "-v", "time", "-t", lines.toString()))
      val text = process.inputStream.bufferedReader().readText()
      process.waitFor()
      text
    } catch (e: Exception) {
      "logcat impossible : $e"
    }
  }

  private fun sendUpdateBroadcasts(): Int {
    val context = context() ?: return -1
    val manager = AppWidgetManager.getInstance(context)
    var count = 0
    for (info in manager.installedProviders) {
      if (info.provider.packageName != context.packageName) continue
      val ids = manager.getAppWidgetIds(info.provider)
      if (ids.isEmpty()) continue
      val intent = Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
      intent.component = info.provider
      intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
      context.sendBroadcast(intent)
      count += ids.size
    }
    return count
  }
}
