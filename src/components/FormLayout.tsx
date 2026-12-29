import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { useTheme } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from './Button';

interface Props {
  children: ReactNode;
  /** The result of what is in the form, shown above Save. */
  summary: string;
  saveDisabled: boolean;
  onSave: () => void;
  error: string | null;
}

/** A scrolling form with its live result and Save held above the keyboard. */
export function FormLayout({ children, summary, saveDisabled, onSave, error }: Props) {
  const { colors } = useTheme();
  const headerHeight = useHeaderHeight();
  // With Liquid Glass the header is transparent and the screen starts underneath
  // it, so there is no header height to make up for above the keyboard.
  const keyboardOffset = isLiquidGlassAvailable() ? 0 : headerHeight;
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={keyboardOffset}
      style={styles.fill}>
      <ScrollView
        // Keeps the top of the form below a transparent header.
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        {children}
      </ScrollView>
      <View
        style={[styles.footer, { borderColor: colors.border, paddingBottom: Math.max(bottom, 12) }]}>
        {!!error && <Text style={{ color: colors.notification }}>{error}</Text>}
        <Text style={[styles.summary, { color: colors.text }]}>{summary}</Text>
        <Button title="Save" onPress={onSave} disabled={saveDisabled} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 16, gap: 16 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  summary: { fontSize: 15, textAlign: 'center' },
});
