import { useState } from "react";
import { Modal, StyleSheet, Text, TextInput, View } from "react-native";
import { OutlineButton } from "./OutlineButton.tsx";
import { colors, fonts } from "./theme.ts";

export function NameDialog({ title, hint, initialName, placeholder, maxLength, saveLabel, cancelLabel, onSave, onClose }: {
  title: string;
  hint: string;
  initialName: string;
  placeholder: string;
  maxLength: number;
  saveLabel: string;
  cancelLabel: string;
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.hint}>{hint}</Text>
          <TextInput
            autoFocus
            accessibilityLabel={title}
            maxLength={maxLength}
            style={styles.input}
            value={name}
            onChangeText={setName}
            onSubmitEditing={() => onSave(name)}
            placeholder={placeholder}
            placeholderTextColor={colors.steelEdge}
          />
          <OutlineButton label={saveLabel} icon="check" onPress={() => onSave(name)} />
          <OutlineButton label={cancelLabel} icon="close" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "#000000c0", justifyContent: "flex-start", paddingTop: 120, paddingHorizontal: 26 },
  dialog: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.redDeep, borderRadius: 6, padding: 18, gap: 12 },
  title: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 18 },
  hint: { color: colors.muted },
  input: { color: colors.text, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.steelEdge, borderRadius: 4, paddingHorizontal: 12, minHeight: 50, fontSize: 18 },
});
