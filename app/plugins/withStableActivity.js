const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

const handledInJavaScript = ["locale", "layoutDirection", "fontScale", "density"];

module.exports = function withStableActivity(config) {
  return withAndroidManifest(config, (mod) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults);
    const current = (activity.$["android:configChanges"] ?? "").split("|").filter(Boolean);
    activity.$["android:configChanges"] = [...new Set([...current, ...handledInJavaScript])].join("|");
    return mod;
  });
};
