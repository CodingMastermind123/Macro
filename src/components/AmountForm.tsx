import { router, useTheme } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { type LogEntry, updateEntryAmount } from '@/db/repos/logEntries';
import { availableUnits, computeTotals, isValidAmount, parseDecimal } from '@/domain/nutrition';

import { Choice } from './Choice';
import { useDb } from './DatabaseProvider';
import { Field } from './Field';
import { SOURCE_NAMES, unitTitle } from './FoodForm';
import { formatKcal, formatMacros } from './format';
import { ReviewLayout } from './ReviewLayout';
import { useSaveOnce } from './useSaveOnce';

const BASIS_NAMES = { per_serving: 'Per serving', per_100g: 'Per 100 g', per_100ml: 'Per 100 ml' };

/** Corrects how much of a past entry was eaten. Its nutrition is its own snapshot. */
export function AmountForm({ entry }: { entry: LogEntry }) {
  const db = useDb();
  const { colors } = useTheme();
  const { food } = entry;
  const { save, saving, error } = useSaveOnce();
  const [amountText, setAmount] = useState(String(entry.amount));
  const [unit, setUnit] = useState(entry.unit);

  const amount = parseDecimal(amountText);
  const totals = isValidAmount(amount) ? computeTotals(food, amount, unit) : null;

  const onSave = () => {
    if (!isValidAmount(amount)) return;
    save(async () => {
      await updateEntryAmount(db, entry.id, amount, unit);
      router.back();
    });
  };

  return (
    <ReviewLayout totals={totals} saveDisabled={!totals || saving} onSave={onSave} error={error}>
      <Text style={[styles.name, { color: colors.text }]}>{food.name}</Text>
      <Text style={{ color: colors.text }}>
        {[food.brand, `Source: ${SOURCE_NAMES[food.source]}`].filter(Boolean).join(' · ')}
      </Text>
      <Field
        label="Amount"
        value={amountText}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        selectTextOnFocus
        problem={isValidAmount(amount) ? null : 'Must be above 0'}
      />
      <Choice
        label="Unit"
        options={availableUnits(food).map((u) => ({ value: u, title: unitTitle(u) }))}
        value={unit}
        onChange={(value) => {
          setUnit(value);
          if (value !== unit) setAmount(value === 'serving' ? '1' : '100');
        }}
      />
      <Text style={{ color: colors.text }}>
        {BASIS_NAMES[food.basis]}: {formatKcal(food.kcal)} kcal · {formatMacros(food)}
      </Text>
    </ReviewLayout>
  );
}

const styles = StyleSheet.create({ name: { fontSize: 22, fontWeight: '600' } });
