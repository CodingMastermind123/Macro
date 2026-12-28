import { useTheme } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import type { Nutrients } from '@/domain/types';

import { formatKcal } from './format';
import { MacroBar } from './MacroBar';

interface Props {
  /** `null` when nothing is logged. */
  totals: Nutrients | null;
  /** None until goals exist. */
  targets?: Nutrients;
}

export function ProgressSummary({ totals, targets }: Props) {
  const { colors } = useTheme();
  const text = { color: colors.text };
  const over = totals && targets ? totals.kcal - targets.kcal : 0;
  return (
    <View style={styles.summary}>
      <View accessible>
        <Text style={[styles.kcal, text]}>
          {formatKcal(totals?.kcal ?? null)}
          {targets && ` / ${formatKcal(targets.kcal)}`}
        </Text>
        <Text style={[styles.caption, text]}>
          {over > 0 ? `kcal · ${formatKcal(over)} over target` : 'kcal'}
        </Text>
      </View>
      <View style={styles.macros}>
        <MacroBar label="Protein" grams={totals?.proteinG ?? null} target={targets?.proteinG} />
        <MacroBar label="Carbs" grams={totals?.carbsG ?? null} target={targets?.carbsG} />
        <MacroBar label="Fat" grams={totals?.fatG ?? null} target={targets?.fatG} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { padding: 16, gap: 16 },
  kcal: { fontSize: 40, fontWeight: '700', textAlign: 'center' },
  caption: { fontSize: 15, textAlign: 'center' },
  macros: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
});
