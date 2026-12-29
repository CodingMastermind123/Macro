import { Stack, useTheme } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text } from 'react-native';

import { useDb } from '@/components/DatabaseProvider';
import { GoalForm, type GoalFormInput } from '@/components/GoalForm';
import type { Db } from '@/db/createDb';
import { getActiveGoal } from '@/db/repos/goals';
import { getProfile } from '@/db/repos/profile';
import { getTargetForDay } from '@/db/repos/targets';
import { getWeights } from '@/db/repos/weights';
import { toDayKey } from '@/domain/dates';
import { currentWeightKg } from '@/domain/trend';

async function load(db: Db): Promise<GoalFormInput> {
  const today = toDayKey(new Date());
  const [profile, goal, target, weights] = await Promise.all([
    getProfile(db),
    getActiveGoal(db),
    getTargetForDay(db, today),
    getWeights(db),
  ]);
  return {
    profile,
    goal,
    manualKcal: target?.method === 'manual' ? target.kcal : null,
    weightKg: currentWeightKg(weights, today),
  };
}

export default function GoalsScreen() {
  const db = useDb();
  const { colors } = useTheme();
  const [input, setInput] = useState<GoalFormInput | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    load(db).then(setInput, (error) => setProblem(String(error)));
  }, [db]);

  return (
    <>
      <Stack.Screen options={{ title: 'Goal' }} />
      {input ? (
        <GoalForm input={input} />
      ) : (
        <ScrollView contentInsetAdjustmentBehavior="automatic">
          {problem ? (
            <Text style={[styles.problem, { color: colors.text }]}>{problem}</Text>
          ) : (
            <ActivityIndicator accessibilityLabel="Loading" />
          )}
        </ScrollView>
      )}
    </>
  );
}

const styles = StyleSheet.create({ problem: { padding: 16, fontSize: 17 } });
