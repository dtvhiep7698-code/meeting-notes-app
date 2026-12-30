import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import mobileAds, { AdsConsent, BannerAd, BannerAdSize, TestIds } from "react-native-google-mobile-ads";
import { colors } from "../ui/theme.ts";

const unitId = process.env.EXPO_PUBLIC_AD_UNIT || TestIds.BANNER;

async function prepareAds(): Promise<boolean> {
  if (unitId !== TestIds.BANNER) {
    await AdsConsent.gatherConsent().catch(() => {});
    if (!(await AdsConsent.getConsentInfo()).canRequestAds) return false;
  }
  await mobileAds().initialize();
  return true;
}

let preparation: Promise<boolean> | null = null;

export function WaitingAd({ label }: { label: string }) {
  const [isReady, setIsReady] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let isMounted = true;
    preparation ??= prepareAds();
    preparation
      .then((canShow) => {
        if (isMounted) setIsReady(canShow);
      })
      .catch(() => {
        preparation = null;
      });
    return () => {
      isMounted = false;
    };
  }, []);

  if (!isReady) return null;
  return (
    <View style={styles.box}>
      {isLoaded && <Text style={styles.label}>{label}</Text>}
      <BannerAd
        unitId={unitId}
        size={BannerAdSize.MEDIUM_RECTANGLE}
        requestOptions={{ requestNonPersonalizedAdsOnly: true }}
        onAdLoaded={() => setIsLoaded(true)}
        onAdFailedToLoad={() => setIsLoaded(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", gap: 6 },
  label: { color: colors.muted, fontSize: 12 },
});
