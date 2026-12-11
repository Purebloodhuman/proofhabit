const { withAppBuildGradle } = require("expo/config-plugins");

module.exports = function withLocalSigning(config) {
  return withAppBuildGradle(config, (c) => {
    const marker = "// ProofHabit local APK signing";
    if (!c.modResults.contents.includes(marker)) {
      c.modResults.contents += `
${marker}
def proofhabitSigningPath = System.getenv('PROOFHABIT_SIGNING_FILE')
if (proofhabitSigningPath) {
    def credentials = new groovy.json.JsonSlurper().parse(new File(proofhabitSigningPath))
    android.signingConfigs.create('proofhabitRelease') {
        storeFile file(credentials.storeFile)
        storePassword credentials.storePassword
        keyAlias credentials.keyAlias
        keyPassword credentials.keyPassword
    }
    android.buildTypes.release.signingConfig = android.signingConfigs.proofhabitRelease
}
`;
    }
    return c;
  });
};
