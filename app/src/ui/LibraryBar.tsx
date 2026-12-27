import { StyleSheet, Text, View } from "react-native";
import type { Strings } from "../i18n/strings.ts";
import { SectionTitle } from "./SectionTitle.tsx";
import { IconButton } from "./TacticalButton.tsx";
import { colors, fonts } from "./theme.ts";

export function LibraryBar({ count, selectedCount, disabled, strings, onSelect, onSelectAll, onRename, onDelete, onClose }: {
  count: number;
  selectedCount: number | null;
  disabled: boolean;
  strings: Strings["library"];
  onSelect: () => void;
  onSelectAll: () => void;
  onRename: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  if (selectedCount === null) {
    return (
      <View style={styles.bar}>
        <SectionTitle title={strings.title} count={count}>
          <IconButton label={strings.select} icon="pencil" disabled={disabled || count === 0} onPress={onSelect} />
        </SectionTitle>
      </View>
    );
  }
  const isEmpty = selectedCount === 0;
  return (
    <View style={[styles.bar, styles.selecting]}>
      <View style={styles.row}>
        <IconButton label={strings.close} icon="close" onPress={onClose} />
        <Text accessibilityLiveRegion="polite" style={styles.count}>{strings.selected(selectedCount)}</Text>
        <IconButton label={strings.selectAll} icon="selectAll" active={selectedCount === count} onPress={onSelectAll} />
        <IconButton label={strings.rename} icon="pencil" disabled={disabled || isEmpty} onPress={onRename} />
        <IconButton label={strings.delete} icon="trash" disabled={disabled || isEmpty} onPress={onDelete} />
      </View>
      {isEmpty && <Text style={styles.hint}>{strings.hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 22, paddingTop: 4, paddingBottom: 6 },
  selecting: { backgroundColor: colors.redFaint, borderBottomWidth: 1, borderBottomColor: colors.redDeep },
  row: { flexDirection: "row", alignItems: "center" },
  count: { flex: 1, color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 18 },
  hint: { color: colors.muted },
});
