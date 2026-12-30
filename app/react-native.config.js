module.exports =
  process.env.EXPO_PUBLIC_EDITION === "personal"
    ? { dependencies: { "react-native-google-mobile-ads": { platforms: { android: null, ios: null } } } }
    : {};
