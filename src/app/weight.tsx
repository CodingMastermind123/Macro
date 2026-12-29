import { Link, Stack, useFocusEffect, useTheme } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { useDb } from '@/components/DatabaseProvider';
import { Field } from '@/components/Field';
import { FoodRow } from '@/components/FoodRow';
import { formatDay, formatLb } from '@/components/format';
import { useToday } from '@/components/useToday';
import { getActiveGoal, type Goal } from '@/db/repos/goals';
import { deleteWeight, getWeights, saveWeight, type WeightEntry } from '@/db/repos/weights';
import { toDayKey } from '@/domain/dates';
import { parseDecimal } from '@/domain/nutrition';
import { currentWeightKg, trendWeightKg, weeklyChangeKg } from '@/domain/trend';
import { isPlausibleWeightLb, kgToLb, lbToKg, WEIGHT_LB_RANGE } from '@/domain/units';

function goalLine(goal: Goal, weightKg: number | null): string {
  const line = `Goal: ${formatLb(goal.goalWeightKg)} lb`;
  if (weightKg === null) return line;
  const left = weightKg - goal.goalWeightKg;
  // Past the goal, seen from the side the goal started on.
  const reached = Math.abs(left) < 0.05 || left * (goal.startWeightKg - goal.goalWeightKg) < 0;
  return `${line} · ${reached ? 'reached' : `${formatLb(Math.abs(left))} lb to go`}`;
}

function changeLine(changeKg: number | null): string {
  if (changeKg === null) return 'Change: — (needs 3 weigh-ins over at least a week)';
  const lb = kgToLb(changeKg);
  const sign = lb > 0.005 ? '+' : lb < -0.005 ? '−' : '';
  return `Change: ${sign}${Math.abs(lb).toFixed(2)} lb a week`;
}

export default function WeightScreen() {
  const db = useDb();
  const { colors } = useTheme();
  const today = useToday();
  const [data, setData] = useState<{ weights: WeightEntry[]; goal: Goal | null } | null>(null);
  const [typed, setTyped] = useState('');
  /** The earlier day being corrected. `null` is a weigh-in for today. */
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const load = useCallback(async () => {
    try {
      const [weights, goal] = await Promise.all([getWeights(db), getActiveGoal(db)]);
      setData({ weights, goal });
    } catch (reason) {
      setError(String(reason));
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function change(task: () => Promise<unknown>) {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    try {
      await task();
      await load();
    } catch (reason) {
      setError(String(reason));
    } finally {
      busy.current = false;
    }
  }

  const lb = parseDecimal(typed);
  const valid = isPlausibleWeightLb(lb);

  const stopEditing = () => {
    setEditing(null);
    setTyped('');
  };

  const onSave = () => {
    if (!isPlausibleWeightLb(lb)) return;
    change(async () => {
      // The date is read now, in case midnight passed with the screen open.
      await saveWeight(db, editing ?? toDayKey(new Date()), lbToKg(lb));
      stopEditing();
    });
  };

  const confirmDelete = (entry: WeightEntry) =>
    Alert.alert(`Delete ${formatDay(entry.day, today)}?`, `${formatLb(entry.weightKg)} lb`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          change(async () => {
            await deleteWeight(db, entry.id);
            stopEditing();
          });
        },
      },
    ]);

  const text = { color: colors.text };
  const weights = data?.weights ?? [];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag">
      <Stack.Screen options={{ title: 'Weight' }} />
      <View style={styles.section}>
        <Field
          label={editing ? `Weight on ${formatDay(editing, today)} (lb)` : 'Weight today (lb)'}
          value={typed}
          onChangeText={setTyped}
          keyboardType="decimal-pad"
          problem={
            typed.trim() === '' || valid
              ? null
              : `Must be between ${WEIGHT_LB_RANGE.min} and ${WEIGHT_LB_RANGE.max}`
          }
        />
        <Button title="Save weight" onPress={onSave} disabled={!valid} />
        {editing && <Button title="Cancel" onPress={stopEditing} secondary />}
        {!!error && <Text style={{ color: colors.notification }}>{error}</Text>}
      </View>

      {data && (
        <View style={styles.section}>
          <Text style={[styles.trend, text]}>
            Trend: {formatLb(trendWeightKg(weights, today))} lb
          </Text>
          <Text style={text}>Average of the last 7 days.</Text>
          <Text style={text}>{changeLine(weeklyChangeKg(weights, today))}</Text>
          {data.goal ? (
            <Text style={text}>{goalLine(data.goal, currentWeightKg(weights, today))}</Text>
          ) : (
            <Link href="/goals" style={[styles.link, { color: colors.primary }]}>
              Set a goal
            </Link>
          )}
        </View>
      )}

      {weights.map((entry) => (
        <FoodRow
          key={entry.id}
          title={`${formatLb(entry.weightKg)} lb`}
          detail={formatDay(entry.day, today)}
          onPress={() => {
            setEditing(entry.day === today ? null : entry.day);
            setTyped(formatLb(entry.weightKg));
          }}
          swipeAction={{ label: 'Delete', run: () => confirmDelete(entry) }}
        />
      ))}
      {data && weights.length === 0 && (
        <Text style={[styles.section, text]}>No weigh-ins yet.</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  section: { padding: 16, gap: 8 },
  trend: { fontSize: 22, fontWeight: '600' },
  link: { fontSize: 17, paddingVertical: 12 },
});
