import { type ComponentProps, useSyncExternalStore } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { NotesPanel } from "../transcript/NotesPanel.tsx";
import { ModelPanel } from "./ModelPanel.tsx";
import { modelStore } from "./modelStore.ts";

export function PhoneNotesPanel(props: ComponentProps<typeof NotesPanel>) {
  const model = useSyncExternalStore(modelStore.subscribe, modelStore.read);
  if (model.kind === "ready" || props.writer.load(props.name)) return <NotesPanel {...props} />;
  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content}>
      <ModelPanel strings={props.strings} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: 22, paddingVertical: 14 },
});
