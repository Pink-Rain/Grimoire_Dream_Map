package expo.modules.dynamiccolors

import android.content.Context
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Couleurs « Material You » du téléphone pour les widgets (coloris « Couleurs du fond d'écran ») ; avant Android 12 : rien. */
class DynamicColorsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DynamicColors")

    Function("getColors") { ->
      readColors()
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
}
