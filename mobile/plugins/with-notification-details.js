const { withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");
module.exports = function withNotificationDetails(config) {
  return withDangerousMod(config, [
    "android",
    async (c) => {
      const root = path.dirname(
        require.resolve("expo-notifications/package.json", {
          paths: [c.modRequest.projectRoot],
        }),
      );
      const file = path.join(
        root,
        "android/src/main/java/expo/modules/notifications/notifications/presentation/builders/ExpoNotificationBuilder.kt",
      );
      let source = fs.readFileSync(file, "utf8");
      const marker = "    // ProofHabit lock-screen public version";
      if (!source.includes(marker)) {
        const anchor = "    builder.setSubText(content.subText)";
        if (!source.includes(anchor))
          throw new Error(
            "Inspect Expo notification privacy integration before building.",
          );
        source = source.replace(
          anchor,
          `${anchor}
${marker}
    if (content.body?.optBoolean("hideLockScreen", false) == true) {
      builder.setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      builder.setPublicVersion(createBuilder().setSmallIcon(icon)
        .setContentTitle("ProofHabit reminder")
        .setContentText("Unlock your phone to view this habit.")
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC).build())
    } else {
      builder.setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
    }`,
        );
        fs.writeFileSync(file, source);
      }
      return c;
    },
  ]);
};
