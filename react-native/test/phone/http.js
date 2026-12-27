// The test's own server is http, which Android refuses in a release build unless the app says otherwise.
const { withAndroidManifest } = require("expo/config-plugins");
module.exports = (config) => withAndroidManifest(config, (it) => { it.modResults.manifest.application[0].$["android:usesCleartextTraffic"] = "true"; return it; });
