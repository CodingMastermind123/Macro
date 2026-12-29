import { router, useTheme } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { type Goal, saveGoalPlan } from '@/db/repos/goals';
import type { Profile } from '@/db/repos/profile';
import { isDayKey, toDayKey } from '@/domain/dates';
import { ACTIVITY_LEVELS, ageOn, formulaBurn, restingKcal, type Sex } from '@/domain/energy';
import { parseDecimal } from '@/domain/nutrition';
import {
  computeTarget,
  estimatedGoalDay,
  FAT_PCT,
  KCAL_PER_DAY_PER_LB_WEEK,
  PROTEIN_G_PER_LB,
  type TargetInput,
} from '@/domain/targets';
import {
  cmToFeetInches,
  feetInchesToCm,
  isPlausibleWeightLb,
  kgToLb,
  lbToKg,
} from '@/domain/units';

import { Button } from './Button';
import { Choice } from './Choice';
import { useDb } from './DatabaseProvider';
import { Field } from './Field';
import { formatDate, formatKcal, formatLb, formatTotals } from './format';
import { FormLayout } from './FormLayout';
import { useSaveOnce } from './useSaveOnce';

export interface GoalFormInput {
  profile: Profile | null;
  goal: Goal | null;
  /** Set when the target in force was typed by hand. */
  manualKcal: number | null;
  /** The trend or latest weight, or `null` when none was ever entered. */
  weightKg: number | null;
}

const positive = (value: number | null) => (value !== null && value > 0 ? value : null);
const plain = (value: number) => String(Math.round(value * 100) / 100);
const required = (ok: boolean, message = 'Required') => (ok ? null : message);

/** Which way the goal lies: 1 is a loss, -1 a gain. */
const direction = (weightKg: number, goalKg: number) =>
  Math.abs(weightKg - goalKg) < 0.05 ? 0 : Math.sign(weightKg - goalKg);

export function GoalForm({ input }: { input: GoalFormInput }) {
  const db = useDb();
  const { colors } = useTheme();
  const { profile, goal } = input;
  const { save, saving, error } = useSaveOnce();
  const height = profile && cmToFeetInches(profile.heightCm);

  const [sex, setSex] = useState<Sex | ''>(profile?.sex ?? '');
  const [birthDate, setBirthDate] = useState(profile?.birthDate ?? '');
  const [feet, setFeet] = useState(height ? String(height.feet) : '');
  const [inches, setInches] = useState(height ? String(height.inches) : '');
  const [activity, setActivity] = useState(profile ? String(profile.activityFactor) : '');
  const [weightText, setWeight] = useState('');
  const [goalText, setGoal] = useState(goal ? formatLb(goal.goalWeightKg) : '');
  const [paceText, setPace] = useState(goal ? plain(Math.abs(goal.rateLbPerWeek)) : '1');
  const [proteinText, setProtein] = useState(
    plain(goal?.proteinGPerLb ?? PROTEIN_G_PER_LB.default),
  );
  const [fatText, setFat] = useState(plain(goal?.fatPct ?? FAT_PCT.default));
  const [manualText, setManual] = useState(input.manualKcal ? plain(input.manualKcal) : '');

  const today = toDayKey(new Date());
  const birth = birthDate.trim();
  const age = isDayKey(birth) && birth <= today ? ageOn(birth, today) : null;
  const ft = positive(parseDecimal(feet));
  const inch = inches.trim() === '' ? 0 : parseDecimal(inches);
  const heightCm = ft !== null && inch !== null && inch < 12 ? feetInchesToCm(ft, inch) : null;
  const parsedLb = parseDecimal(weightText);
  const typedLb = isPlausibleWeightLb(parsedLb) ? parsedLb : null;
  const weightKg = input.weightKg ?? (typedLb === null ? null : lbToKg(typedLb));
  const goalLb = positive(parseDecimal(goalText));
  const goalKg = goalLb === null ? null : lbToKg(goalLb);
  const pace = parseDecimal(paceText);
  const protein = parseDecimal(proteinText);
  const fat = parseDecimal(fatText);
  const manual = manualText.trim() === '' ? null : positive(parseDecimal(manualText));
  const manualOk = manualText.trim() === '' || manual !== null;
  const level = ACTIVITY_LEVELS.find((l) => String(l.factor) === activity);

  let plan: (TargetInput & { resting: number }) | null = null;
  if (
    sex !== '' &&
    age !== null &&
    heightCm !== null &&
    weightKg !== null &&
    goalKg !== null &&
    level &&
    pace !== null &&
    protein !== null &&
    fat !== null &&
    manualOk
  ) {
    const resting = restingKcal(sex, weightKg, heightCm, age);
    plan = {
      resting,
      sex,
      age,
      heightCm,
      weightKg,
      goalWeightKg: goalKg,
      burnKcal: formulaBurn(resting, level.factor),
      rateLbPerWeek: direction(weightKg, goalKg) * pace,
      proteinGPerLb: protein,
      fatPct: fat,
      manualKcal: manual,
    };
  }
  const result = plan && computeTarget(plan);
  const target = result?.ok ? result.target : null;

  const deficit = plan && target ? plan.burnKcal - target.kcal : 0;
  const goalDay =
    plan && target
      ? estimatedGoalDay(
          today,
          plan.weightKg,
          plan.goalWeightKg,
          plan.manualKcal != null ? deficit / KCAL_PER_DAY_PER_LB_WEEK : plan.rateLbPerWeek,
        )
      : null;

  // The nearest allowed plan, offered but never applied without being asked for.
  const closest = result && !result.ok ? result.closest : null;
  const suggested = closest && computeTarget(closest);
  const suggestedKcal = suggested?.ok ? suggested.target.kcal : null;

  const useSuggestion = () => {
    if (!closest || suggestedKcal === null) return;
    setGoal(formatLb(closest.goalWeightKg));
    setProtein(plain(closest.proteinGPerLb));
    setFat(plain(closest.fatPct));
    // A pace that points away from the goal cannot be typed as a pace.
    const way = direction(closest.weightKg, closest.goalWeightKg);
    if (closest.manualKcal != null || closest.rateLbPerWeek * way < 0) {
      setManual(String(suggestedKcal));
    } else {
      setManual('');
      setPace(plain(Math.abs(closest.rateLbPerWeek)));
    }
  };

  const onSave = () => {
    if (!plan || !target || !level) return;
    save(async () => {
      const day = toDayKey(new Date());
      await saveGoalPlan(db, {
        profile: {
          sex: plan.sex,
          birthDate: birth,
          heightCm: plan.heightCm,
          activityFactor: level.factor,
        },
        goal: {
          startWeightKg: plan.weightKg,
          goalWeightKg: plan.goalWeightKg,
          rateLbPerWeek: plan.rateLbPerWeek,
          proteinGPerLb: plan.proteinGPerLb,
          fatPct: plan.fatPct,
        },
        target: {
          ...target,
          effectiveDay: day,
          burnKcal: plan.burnKcal,
          method: plan.manualKcal != null ? 'manual' : 'formula',
        },
        weighIn: input.weightKg === null ? { day, weightKg: plan.weightKg } : undefined,
      });
      router.back();
    });
  };

  const text = { color: colors.text };
  const summary = target
    ? formatTotals(target)
    : result
      ? 'Fix the problem above to save'
      : 'Fill in the marked fields to see your target';

  return (
    <FormLayout summary={summary} saveDisabled={!target || saving} onSave={onSave} error={error}>
      <Choice
        label="Sex (used by the calorie formula)"
        options={[
          { value: 'male', title: 'Male' },
          { value: 'female', title: 'Female' },
        ]}
        value={sex}
        onChange={setSex}
      />
      <Field
        label="Birth date"
        value={birthDate}
        onChangeText={setBirthDate}
        keyboardType="numbers-and-punctuation"
        placeholder="YYYY-MM-DD"
        problem={required(age !== null, 'Use YYYY-MM-DD')}
      />
      <View style={styles.row}>
        <Field
          label="Height (ft)"
          value={feet}
          onChangeText={setFeet}
          keyboardType="decimal-pad"
          problem={required(ft !== null)}
        />
        <Field
          label="Height (in)"
          value={inches}
          onChangeText={setInches}
          keyboardType="decimal-pad"
          placeholder="0"
          problem={required(inch !== null && inch < 12, 'Must be under 12')}
        />
      </View>
      <Choice
        label="Activity"
        options={ACTIVITY_LEVELS.map((l) => ({ value: String(l.factor), title: l.name }))}
        value={activity}
        onChange={setActivity}
      />
      <Text style={text}>
        {ACTIVITY_LEVELS.map((l) => `${l.name}: ${l.description}`).join('\n')}
      </Text>

      {input.weightKg === null ? (
        <Field
          label="Current weight (lb)"
          value={weightText}
          onChangeText={setWeight}
          keyboardType="decimal-pad"
          problem={required(typedLb !== null, weightText.trim() ? 'Check the number' : 'Required')}
        />
      ) : (
        <Text style={text}>Current weight: {formatLb(input.weightKg)} lb, from your weigh-ins</Text>
      )}
      <Field
        label="Goal weight (lb)"
        value={goalText}
        onChangeText={setGoal}
        keyboardType="decimal-pad"
        problem={required(goalKg !== null)}
      />
      <Field
        label="Pace toward the goal (lb a week)"
        value={paceText}
        onChangeText={setPace}
        keyboardType="decimal-pad"
        problem={required(pace !== null)}
      />
      <View style={styles.row}>
        <Field
          label="Protein (g per lb)"
          value={proteinText}
          onChangeText={setProtein}
          keyboardType="decimal-pad"
          problem={required(protein !== null)}
        />
        <Field
          label="Fat (% of calories)"
          value={fatText}
          onChangeText={setFat}
          keyboardType="decimal-pad"
          problem={required(fat !== null)}
        />
      </View>
      <Field
        label="Calories by hand"
        value={manualText}
        onChangeText={setManual}
        keyboardType="decimal-pad"
        placeholder="Optional, replaces the calculation"
        problem={required(manualOk, 'Must be above 0')}
      />

      {plan && (
        <View accessible style={styles.working}>
          <Text style={text}>Resting burn: {formatKcal(plan.resting)} kcal</Text>
          <Text style={text}>Daily burn: {formatKcal(plan.burnKcal)} kcal</Text>
          {target && (
            <>
              <Text style={text}>
                {deficit < 0 ? 'Surplus' : 'Deficit'}: {formatKcal(Math.abs(deficit))} kcal a day
              </Text>
              <Text style={text}>Target: {formatKcal(target.kcal)} kcal a day</Text>
              <Text style={text}>Estimated goal date: {goalDay ? formatDate(goalDay) : '—'}</Text>
            </>
          )}
        </View>
      )}

      {result && !result.ok && (
        <View style={styles.working}>
          {result.problems.map((problem) => (
            <Text key={problem.kind} accessibilityRole="alert" style={{ color: colors.notification }}>
              {problem.message}
            </Text>
          ))}
          {closest && suggestedKcal !== null && (
            <>
              <Text style={text}>
                Closest allowed: {formatKcal(suggestedKcal)} kcal a day, goal{' '}
                {kgToLb(closest.goalWeightKg).toFixed(1)} lb, protein{' '}
                {plain(closest.proteinGPerLb)} g per lb, fat {plain(closest.fatPct)}%.
              </Text>
              <Button title="Use this plan" onPress={useSuggestion} secondary />
            </>
          )}
        </View>
      )}
    </FormLayout>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  working: { gap: 4 },
});
