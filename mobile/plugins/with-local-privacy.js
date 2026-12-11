const { withInfoPlist } = require("expo/config-plugins");
// Encryption keys are installation-scoped. Android allowBackup=false excludes
// private DB/vault files. iOS file backup exclusion is set by the native helper
// below via an Expo-owned, generated AppDelegate patch.
const { withAppDelegate } = require("expo/config-plugins");
module.exports = function withLocalPrivacy(config) {
  config = withInfoPlist(config, (c) => {
    c.modResults.NSPhotoLibraryAddUsageDescription = undefined;
    return c;
  });
  return withAppDelegate(config, (c) => {
    if (c.modResults.language !== "swift")
      throw new Error(
        "ProofHabit privacy configuration expects a Swift AppDelegate.",
      );
    const marker =
      "// ProofHabit: exclude local private storage from iCloud backup";
    if (c.modResults.contents.includes(marker)) return c;
    const line = "    let factory = ExpoReactNativeFactory(delegate: delegate)";
    if (!c.modResults.contents.includes(line))
      throw new Error(
        "AppDelegate changed. Review the iOS backup-exclusion plugin before release.",
      );
    const addition = `${marker}
    for directory in [FileManager.SearchPathDirectory.documentDirectory, .applicationSupportDirectory] {
      if var url = FileManager.default.urls(for: directory, in: .userDomainMask).first {
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? url.setResourceValues(values)
      }
    }
`;
    c.modResults.contents = c.modResults.contents.replace(
      line,
      addition + line,
    );
    return c;
  });
};
