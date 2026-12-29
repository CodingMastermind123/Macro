import { router, useTheme } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { logFood } from '@/db/repos/logEntries';
import { toDayKey } from '@/domain/dates';
import {
  availableUnits,
  computeTotals,
  hasEnergyMismatch,
  isValidAmount,
  isValidNutrient,
  parseDecimal,
} from '@/domain/nutrition';
import type { Basis, FoodSource, PartialNutrients, ResolvedFood, Unit } from '@/domain/types';
import type { ReviewInput } from '@/services/drafts';

import { Choice } from './Choice';
import { useDb } from './DatabaseProvider';
import { Field } from './Field';
import { FormLayout } from './FormLayout';
import { BASIS_NAMES, formatDay, formatTotals } from './format';
import { useSaveOnce } from './useSaveOnce';

export const SOURCE_NAMES: Record<FoodSource, string> = {
  manual: 'Manual',
  usda: 'USDA',
  open_food_facts: 'Open Food Facts',
  ai_estimate: 'AI estimate',
};

const BASES = (['per_serving', 'per_100g', 'per_100ml'] satisfies Basis[]).map((value) => ({
  value,
  title: BASIS_NAMES[value],
}));

const NUTRIENTS: { key: keyof PartialNutrients; label: string }[] = [
  { key: 'kcal', label: 'Calories (kcal)' },
  { key: 'proteinG', label: 'Protein (g)' },
  { key: 'carbsG', label: 'Carbs (g)' },
  { key: 'fatG', label: 'Fat (g)' },
];

export const unitTitle = (unit: Unit) => (unit === 'serving' ? 'servings' : unit);

const defaultAmount = (unit: Unit) => (unit === 'serving' ? '1' : '100');
const text = (value: number | null) => (value === null ? '' : String(value));

/** The whole food, editable. The only place a new entry is saved. */
export function FoodForm({ input, day }: { input: ReviewInput; day?: string }) {
  const db = useDb();
  const { colors } = useTheme();
  const { draft } = input;
  const { save, saving, error } = useSaveOnce();

  const [name, setName] = useState(draft.name);
  const [brand, setBrand] = useState(draft.brand ?? '');
  const [basis, setBasis] = useState(draft.basis);
  const [nutrients, setNutrients] = useState({
    kcal: text(draft.kcal),
    proteinG: text(draft.proteinG),
    carbsG: text(draft.carbsG),
    fatG: text(draft.fatG),
  });
  const [servingLabel, setServingLabel] = useState(draft.servingLabel ?? '');
  const [servingSize, setServingSize] = useState(text(draft.servingSize));
  const [sizeUnit, setSizeUnit] = useState<'g' | 'ml'>(
    draft.servingSizeUnit ?? (draft.basis === 'per_100ml' ? 'ml' : 'g'),
  );
  const [isSaved, setIsSaved] = useState(input.isSaved ?? false);

  const size = parseDecimal(servingSize);
  const hasSize = isValidAmount(size);
  const serving = {
    basis,
    servingSize: hasSize ? size : null,
    servingSizeUnit: hasSize ? sizeUnit : null,
  };
  const units = availableUnits(serving);

  const [chosenUnit, setUnit] = useState<Unit>(input.unit ?? units[0]);
  const unit = units.includes(chosenUnit) ? chosenUnit : units[0];
  const [typedAmount, setAmount] = useState<string | null>(text(input.amount ?? null) || null);
  // `null` follows the unit, so that picking another unit never turns 100 g into 100 servings.
  const amountText = typedAmount ?? defaultAmount(unit);
  const amount = parseDecimal(amountText);

  const parsed = {
    kcal: parseDecimal(nutrients.kcal),
    proteinG: parseDecimal(nutrients.proteinG),
    carbsG: parseDecimal(nutrients.carbsG),
    fatG: parseDecimal(nutrients.fatG),
  };
  const sizeProblem = servingSize.trim() !== '' && !hasSize ? 'Must be above 0' : null;
  const complete =
    name.trim() !== '' && !sizeProblem && Object.values(parsed).every(isValidNutrient);

  const food: ResolvedFood | null = complete
    ? {
        ...draft,
        ...serving,
        ...(parsed as ResolvedFood),
        name: name.trim(),
        brand: brand.trim() || null,
        servingLabel: servingLabel.trim() || null,
      }
    : null;
  const totals = food && isValidAmount(amount) ? computeTotals(food, amount, unit) : null;

  const onSave = () => {
    if (!food || !isValidAmount(amount)) return;
    save(async () => {
      await logFood(db, {
        food,
        foodId: input.foodId ?? null,
        isSaved,
        amount,
        unit,
        day: day ?? toDayKey(new Date()),
      });
      router.dismissTo('/');
    });
  };

  return (
    <FormLayout summary={formatTotals(totals)} saveDisabled={!totals || saving} onSave={onSave} error={error}>
      <Text style={[styles.badge, { color: colors.text, borderColor: colors.border }]}>
        Source: {SOURCE_NAMES[draft.source]}
      </Text>
      {!!day && (
        <Text style={{ color: colors.text }}>Logging to {formatDay(day, toDayKey(new Date()))}</Text>
      )}

      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        problem={name.trim() === '' ? 'Required' : null}
      />

      <View style={styles.row}>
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
          options={units.map((u) => ({ value: u, title: unitTitle(u) }))}
          value={unit}
          onChange={(value) => {
            if (value === unit) return;
            setUnit(value);
            setAmount(null);
          }}
        />
      </View>

      <Choice
        label="Nutrition is"
        options={BASES}
        value={basis}
        onChange={(value) => {
          setBasis(value);
          setUnit(value === 'per_100g' ? 'g' : value === 'per_100ml' ? 'ml' : 'serving');
          setAmount(null);
          if (value !== 'per_serving') setSizeUnit(value === 'per_100ml' ? 'ml' : 'g');
        }}
      />

      <View style={styles.row}>
        {NUTRIENTS.map(({ key, label }) => (
          <Field
            key={key}
            label={label}
            value={nutrients[key]}
            onChangeText={(value) => setNutrients((all) => ({ ...all, [key]: value }))}
            keyboardType="decimal-pad"
            problem={isValidNutrient(parsed[key]) ? null : 'Required'}
          />
        ))}
      </View>
      {hasEnergyMismatch(parsed) && (
        <Text accessibilityRole="alert" style={{ color: colors.text }}>
          Check the numbers: the calories do not match the protein, carbs and fat. You can still
          save.
        </Text>
      )}

      <View style={styles.row}>
        <Field
          label="Serving size"
          value={servingSize}
          onChangeText={setServingSize}
          keyboardType="decimal-pad"
          placeholder="Optional"
          problem={sizeProblem}
        />
        <Choice
          label="Serving size in"
          options={[
            { value: 'g', title: 'g' },
            { value: 'ml', title: 'ml' },
          ]}
          value={sizeUnit}
          onChange={setSizeUnit}
        />
      </View>
      <Field
        label="Serving name"
        value={servingLabel}
        onChangeText={setServingLabel}
        placeholder="Optional, such as 1 cup"
      />
      <Field label="Brand" value={brand} onChangeText={setBrand} placeholder="Optional" />

      <View style={styles.switchRow}>
        <Text style={[styles.switchLabel, { color: colors.text }]}>Save to my foods</Text>
        <Switch accessibilityLabel="Save to my foods" value={isSaved} onValueChange={setIsSaved} />
      </View>
    </FormLayout>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 13,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  switchRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchLabel: { fontSize: 17, flexShrink: 1 },
});
