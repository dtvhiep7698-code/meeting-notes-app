import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { Strings } from "../i18n/strings.ts";
import { CutPanel } from "../ui/CutPanel.tsx";
import { Icon, type IconName } from "../ui/Icon.tsx";
import { OutlineButton } from "../ui/OutlineButton.tsx";
import { SectionTitle } from "../ui/SectionTitle.tsx";
import { colors, fonts } from "../ui/theme.ts";
import { paidPlans, suggestPlan, yearlySaving } from "./plans.ts";

function Feature({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.feature}>
      <Icon name={icon} size={20} color={icon === "close" ? colors.muted : colors.red} />
      <Text style={[styles.featureText, icon === "close" && styles.muted]}>{text}</Text>
    </View>
  );
}

export function PlansScreen({ strings, hours }: { strings: Strings["plans"]; hours: number }) {
  const [isYearly, setIsYearly] = useState(false);
  const suggested = hours > 0 ? suggestPlan(hours) : null;
  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <SectionTitle title={strings.title} />
      {suggested && (
        <CutPanel tone="alert" cut={8} style={styles.suggestion}>
          <Icon name="info" color={colors.red} />
          <Text style={styles.featureText}>
            {strings.suggestion(Math.ceil(hours), strings.names[suggested.key], suggested.hours)}
          </Text>
        </CutPanel>
      )}

      <CutPanel style={styles.plan}>
        <View style={styles.heading}>
          <Text style={styles.name}>{strings.names.free}</Text>
          <Text style={styles.badge}>{strings.current}</Text>
        </View>
        <Feature icon="check" text={strings.record} />
        <Feature icon="check" text={strings.offlineTranscript} />
        <Feature icon="close" text={strings.noAi} />
      </CutPanel>

      <View accessibilityRole="radiogroup" style={styles.periods}>
        {[false, true].map((yearly) => (
          <Pressable
            key={String(yearly)}
            accessibilityRole="radio"
            accessibilityState={{ checked: yearly === isYearly }}
            onPress={() => setIsYearly(yearly)}
            style={[styles.period, yearly === isYearly && styles.chosen]}
          >
            <Text style={styles.periodLabel}>{yearly ? strings.yearly : strings.monthly}</Text>
          </Pressable>
        ))}
      </View>

      {paidPlans.map((plan) => (
        <CutPanel key={plan.key} style={styles.plan}>
          <View style={styles.heading}>
            <Text style={styles.name}>{strings.names[plan.key]}</Text>
            {plan === suggested && <Text style={styles.badge}>{strings.suggested}</Text>}
          </View>
          <Text style={styles.price}>
            ${isYearly ? plan.yearlyPrice : plan.monthlyPrice}
            <Text style={styles.muted}> {isYearly ? strings.perYear(yearlySaving(plan)) : strings.perMonth}</Text>
          </Text>
          <Feature icon="check" text={strings.hours(plan.hours)} />
          <Feature icon="check" text={strings.cloudTranscript} />
          <Feature icon="check" text={strings.summary} />
          <OutlineButton label={strings.notOnSale} icon="lock" disabled onPress={() => {}} />
        </CutPanel>
      ))}
      <Text style={styles.muted}>{strings.ads}</Text>
      <Text style={styles.muted}>{strings.credits}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 32, gap: 14 },
  suggestion: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 },
  plan: { gap: 10 },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  name: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 22 },
  badge: { color: colors.red, borderWidth: 1, borderColor: colors.red, borderRadius: 3, paddingHorizontal: 8, paddingVertical: 2, fontFamily: fonts.condensed, fontWeight: "700" },
  price: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 28 },
  feature: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  featureText: { flex: 1, color: colors.text, fontSize: 15, lineHeight: 21 },
  periods: { flexDirection: "row", gap: 8 },
  period: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.steelEdge, borderRadius: 4 },
  chosen: { borderColor: colors.red, backgroundColor: colors.redPanel },
  periodLabel: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 16 },
  muted: { color: colors.muted, fontSize: 14, fontWeight: "400" },
});
