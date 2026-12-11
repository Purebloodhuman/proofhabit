package expo.modules.proofhabitalarm

import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ProofHabitAlarmModule : Module() {
  private val context: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  override fun definition() = ModuleDefinition {
    Name("ProofHabitAlarm")
    AsyncFunction("permissions") {
      val manager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      val notifications = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      mapOf("exact" to (Build.VERSION.SDK_INT < 31 || manager.canScheduleExactAlarms()),
        "fullScreen" to (Build.VERSION.SDK_INT < 34 || notifications.canUseFullScreenIntent()),
        "batteryUnrestricted" to ((context.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isIgnoringBatteryOptimizations(context.packageName)),
        "volume" to ((context.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager).getStreamVolume(android.media.AudioManager.STREAM_ALARM)))
    }
    AsyncFunction("openPermission") { kind: String ->
      val action = if (kind == "sound") Settings.ACTION_SOUND_SETTINGS
        else if (kind == "battery") Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS
        else if (kind == "screen" && Build.VERSION.SDK_INT >= 34) Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT
        else if (kind == "exact" && Build.VERSION.SDK_INT >= 31) Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM
        else Settings.ACTION_APPLICATION_DETAILS_SETTINGS
      val intent = Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      if (kind != "sound" && kind != "battery") intent.data = Uri.parse("package:" + context.packageName)
      context.startActivity(intent)
    }
    AsyncFunction("reconcile") { json: String -> AlarmEngine.reconcile(context, json) }
    AsyncFunction("test") { AlarmEngine.test(context) }
    AsyncFunction("testPair") { AlarmEngine.testPair(context) }
    AsyncFunction("cancelAll") { AlarmEngine.cancelAll(context) }
    AsyncFunction("actions") { AlarmEngine.actions(context) }
    AsyncFunction("status") { AlarmEngine.status(context) }
    AsyncFunction("acknowledge") { token: String -> AlarmEngine.acknowledge(context, token) }
  }
}
