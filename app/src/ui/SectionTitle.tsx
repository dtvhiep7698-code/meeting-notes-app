import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "./theme.ts";

export function SectionTitle({ title, count, children }: { title: string; count?: number; children?: ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.line} />
      {children}
      {count !== undefined && <Text style={styles.count}>{count}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 6 },
  title: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 20 },
  line: { flex: 1, height: 1, backgroundColor: colors.steelEdge },
  count: { color: colors.red, backgroundColor: colors.redFaint, borderWidth: 1, borderColor: colors.redDeep, borderRadius: 4, paddingHorizontal: 11, paddingVertical: 3, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 17 },
});
