package expo.modules.notifications.notifications.triggers

import android.os.Bundle
import expo.modules.notifications.notifications.interfaces.SchedulableNotificationTrigger
import kotlinx.parcelize.Parcelize
import java.util.Date

// Serialized by Expo's notification store; rescheduled by its receiver without JS running.
@Parcelize
class ProofHabitIntervalTrigger(
  override val channelId: String?,
  val anchor: Long,
  val interval: Long,
  val quietStart: Int,
  val quietEnd: Int,
  val zone: String
) : ChannelAwareTrigger(channelId), SchedulableNotificationTrigger {
  override fun toBundle(): Bundle = bundleWithChannelId(
    "type" to "proofhabitInterval", "anchor" to anchor, "interval" to interval,
    "quietStart" to quietStart, "quietEnd" to quietEnd, "zone" to zone, "repeats" to true
  )
  override fun nextTriggerDate(): Date = Date(
    ProofHabitSchedule.next(anchor, interval, System.currentTimeMillis(), quietStart, quietEnd, zone)
  )
}
