const { withGradleProperties } = require("expo/config-plugins");

const slimProperties = {
  "expo.gif.enabled": "false",
  "expo.webp.enabled": "false",
  "android.enableShrinkResourcesInReleaseBuilds": "true",
};

module.exports = function withSlimAndroid(config) {
  return withGradleProperties(config, (gradle) => {
    gradle.modResults = [
      ...gradle.modResults.filter((entry) => entry.type !== "property" || !(entry.key in slimProperties)),
      ...Object.entries(slimProperties).map(([key, value]) => ({ type: "property", key, value })),
    ];
    return gradle;
  });
};
