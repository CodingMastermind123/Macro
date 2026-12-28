import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { useTheme } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Nutrients } from '@/domain/types';

import { Button } from './Button';
import { formatKcal, formatMacros } from './format';

interface Props {
  children: ReactNode;
  totals: Nutrients | null;
  saveDisabled: boolean;
  onSave: () => void;
  error: string | null;
}

/** A scrolling form with the live totals and Save held above the keyboard. */
export function ReviewLayout({ children, totals, saveDisabled, onSave, error }: Props) {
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
        <Text style={[styles.totals, { color: colors.text }]}>
          {totals
            ? `${formatKcal(totals.kcal)} kcal · ${formatMacros(totals)}`
            : 'Fill in the marked fields to see the total'}
        </Text>
        <Button title="Save" onPress={onSave} disabled={saveDisabled} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 16, gap: 16 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  totals: { fontSize: 15, textAlign: 'center' },
});
