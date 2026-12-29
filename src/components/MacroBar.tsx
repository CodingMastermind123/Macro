import { useTheme } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { formatGrams } from './format';

interface Props {
  label: string;
  grams: number | null;
  /** Without a target only the amount is shown, with no bar. */
  target?: number;
}

export function MacroBar({ label, grams, target }: Props) {
  const { colors } = useTheme();
  const over = target !== undefined && grams !== null && grams > target;
  return (
    <View accessible style={styles.macro}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <Text style={[styles.value, { color: colors.text }]}>
        {formatGrams(grams)}
        {target !== undefined && ` / ${formatGrams(target)}`} g
      </Text>
      {target !== undefined && (
        <View style={[styles.track, { backgroundColor: colors.border }]}>
          <View
            style={[
              styles.fill,
              {
                backgroundColor: colors.primary,
                width: `${target > 0 ? Math.min(100, (100 * (grams ?? 0)) / target) : 0}%`,
              },
            ]}
          />
        </View>
      )}
      {over && (
        <Text style={[styles.label, { color: colors.text }]}>
          {formatGrams(grams - target)} g over
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  macro: { flex: 1, minWidth: 90, gap: 4 },
  label: { fontSize: 13 },
  value: { fontSize: 17, fontWeight: '600' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6 },
});
