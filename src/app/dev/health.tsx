import { Redirect, Stack, useTheme } from 'expo-router';
import { useState } from 'react';
import { Button, ScrollView, StyleSheet, Text, View } from 'react-native';

import { addDays, dayKeyToLocalDate, toDayKey } from '@/domain/dates';
import { activityName } from '@/services/health/activityNames';
import {
  type DailyTotals,
  getDailyTotals,
  getWorkouts,
  isAvailable,
  requestReadAccess,
  type Workout,
} from '@/services/health/healthkit';

interface Report {
  loadedAt: Date;
  today: string;
  totals: DailyTotals[] | null;
  workouts: Workout[] | null;
  errors: string[];
}

function describeError(label: string, error: unknown): string {
  const detail =
    error instanceof Error
      ? `${error.name}: ${error.message}\n${error.stack ?? ''}`
      : JSON.stringify(error);
  return `${label}: ${detail}`;
}

const format = (value: number | null, digits = 0) =>
  value === null ? '—' : value.toFixed(digits);

const formatTotals = (t: DailyTotals) =>
  `steps ${format(t.steps)} · ${format(t.distanceMi, 2)} mi · ` +
  `active ${format(t.activeKcal)} kcal · resting ${format(t.restingKcal)} kcal`;

async function loadReport(): Promise<Report> {
  const now = new Date();
  const today = toDayKey(now);
  const firstDay = addDays(today, -6);
  const report: Report = { loadedAt: now, today, totals: null, workouts: null, errors: [] };

  try {
    if (!isAvailable()) {
      report.errors.push('Health data is not available on this device.');
      return report;
    }
    await requestReadAccess();
  } catch (error) {
    report.errors.push(describeError('Authorization', error));
    return report;
  }

  // Loaded separately so that one failing does not hide the other.
  await Promise.all([
    getDailyTotals(firstDay, today).then(
      (totals) => (report.totals = totals),
      (error) => report.errors.push(describeError('Daily totals', error)),
    ),
    getWorkouts(dayKeyToLocalDate(firstDay), now).then(
      (workouts) => (report.workouts = workouts),
      (error) => report.errors.push(describeError('Workouts', error)),
    ),
  ]);
  return report;
}

/** Development builds only. It is a diagnostic, not part of the product. */
export default function HealthDiagnosticRoute() {
  return __DEV__ ? <HealthDiagnosticScreen /> : <Redirect href="/" />;
}

function HealthDiagnosticScreen() {
  const { colors } = useTheme();
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    setReport(await loadReport());
    setLoading(false);
  }

  const text = { color: colors.text };
  const heading = [styles.heading, text];
  const today = report?.totals?.find((t) => t.day === report.today);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Health diagnostic' }} />
      <Button
        title={loading ? 'Loading…' : 'Request access and load'}
        onPress={load}
        disabled={loading}
      />

      {report && (
        <View style={styles.section}>
          <Text style={text}>Loaded {report.loadedAt.toLocaleString()}</Text>
          {report.errors.map((error) => (
            <Text key={error} selectable style={styles.error}>
              {error}
            </Text>
          ))}
        </View>
      )}

      {today && (
        <View style={styles.section}>
          <Text style={heading}>Today</Text>
          <Text style={text}>Steps: {format(today.steps)}</Text>
          <Text style={text}>Distance: {format(today.distanceMi, 2)} mi</Text>
          <Text style={text}>Active energy: {format(today.activeKcal)} kcal</Text>
          <Text style={text}>Resting energy: {format(today.restingKcal)} kcal</Text>
        </View>
      )}

      {report?.totals && (
        <View style={styles.section}>
          <Text style={heading}>Last 7 days</Text>
          {report.totals.toReversed().map((t) => (
            <Text key={t.day} style={text}>
              {t.day}: {formatTotals(t)}
            </Text>
          ))}
        </View>
      )}

      {report?.workouts && (
        <View style={styles.section}>
          <Text style={heading}>Workouts, last 7 days</Text>
          {report.workouts.length === 0 && <Text style={text}>None found.</Text>}
          {report.workouts.map((w) => (
            <Text key={w.uuid} style={text}>
              {activityName(w.activityType)} · {w.startAt.toLocaleString()} ·{' '}
              {(w.durationS / 60).toFixed(0)} min · {format(w.activeKcal)} kcal · {w.sourceName}
            </Text>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  section: { gap: 8 },
  heading: { fontSize: 17, fontWeight: '600' },
  error: { color: '#d00' },
});
