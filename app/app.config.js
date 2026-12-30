const testAdMobAppId = "ca-app-pub-3940256099942544~3347511713";

const editions = {
  personal: {
    name: "Meeting Notes",
    package: "com.meetingnotes.spike",
    plugins: [["./plugins/withPrivatePc.js", { certificate: "certs/pc-ca.pem" }]],
  },
  public: {
    name: "Red Memo Note",
    package: "com.meetingnotes.app",
    plugins: [["react-native-google-mobile-ads", { androidAppId: process.env.ADMOB_APP_ID || testAdMobAppId, delayAppMeasurementInit: true }]],
  },
};

module.exports = ({ config }) => {
  const key = process.env.EXPO_PUBLIC_EDITION ?? "public";
  const edition = editions[key];
  if (!edition) throw new Error(`Unknown EXPO_PUBLIC_EDITION "${key}". Use personal or public.`);
  return {
    ...config,
    name: edition.name,
    android: { ...config.android, package: edition.package },
    plugins: [...config.plugins, ...edition.plugins],
  };
};
