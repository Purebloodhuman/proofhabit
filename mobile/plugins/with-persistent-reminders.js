/* global __dirname */
const { withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

// Expo 57's public interval trigger cannot anchor its first delivery in the future.
// Add an anchored trigger to its existing persistent scheduler and boot receiver.
module.exports = function withPersistentReminders(config) {
  return withDangerousMod(config, [
    "android",
    async (c) => {
      const root = path.dirname(
        require.resolve("expo-notifications/package.json", {
          paths: [c.modRequest.projectRoot],
        }),
      );
      const native = path.join(
        root,
        "android/src/main/java/expo/modules/notifications/notifications",
      );
      for (const file of [
        "ProofHabitSchedule.java",
        "ProofHabitIntervalTrigger.kt",
      ])
        fs.copyFileSync(
          path.join(__dirname, "native", file),
          path.join(native, "triggers", file),
        );
      const scheduler = path.join(
        native,
        "scheduling/NotificationScheduler.kt",
      );
      let source = fs.readFileSync(scheduler, "utf8");
      const marker = '      "proofhabitInterval" ->';
      if (!source.includes(marker)) {
        const entry = '      "timeInterval" -> {';
        if (!source.includes(entry))
          throw new Error(
            "Unsupported Expo notification scheduler; inspect anchored trigger integration.",
          );
        source = source.replace(
          entry,
          `${marker} {
        val anchor = params["anchor"] as? Number ?: throw InvalidArgumentException("Missing reminder anchor")
        val interval = params["interval"] as? Number ?: throw InvalidArgumentException("Missing reminder interval")
        if (interval.toLong() < 60000L) throw InvalidArgumentException("Reminder interval too short")
        expo.modules.notifications.notifications.triggers.ProofHabitIntervalTrigger(
          channelId, anchor.toLong(), interval.toLong(),
          (params["quietStart"] as? Number)?.toInt() ?: -1,
          (params["quietEnd"] as? Number)?.toInt() ?: -1,
          params.getString("zone", "UTC") ?: "UTC"
        )
      }
${entry}`,
        );
        fs.writeFileSync(scheduler, source);
      }
      return c;
    },
  ]);
};
