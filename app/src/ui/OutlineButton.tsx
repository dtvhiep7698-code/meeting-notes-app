import { Pressable, StyleSheet, Text } from "react-native";
import { Icon, type IconName } from "./Icon.tsx";
import { colors, fonts } from "./theme.ts";

export function OutlineButton({ label, icon, onPress, disabled = false }: {
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { opacity: disabled ? 0.45 : pressed ? 0.6 : 1 }]}
    >
      <Icon name={icon} size={20} color={colors.red} />
      <Text numberOfLines={1} style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.redDeep, borderRadius: 4, backgroundColor: colors.redFaint },
  label: { flexShrink: 1, color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 16 },
});
