module.exports =
  process.env.EXPO_PUBLIC_EDITION === "personal"
    ? { dependencies: { "llama.rn": { platforms: { android: null, ios: null } } } }
    : {};
