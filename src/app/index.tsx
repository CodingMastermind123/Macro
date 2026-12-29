import { Link, router, Stack, useFocusEffect, useTheme } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { AddButton } from '@/components/AddButton';
import { useDb } from '@/components/DatabaseProvider';
import { FoodRow } from '@/components/FoodRow';
import { formatAmount, formatDay, formatKcal, formatMacros } from '@/components/format';
import { ProgressSummary } from '@/components/ProgressSummary';
import { useToday } from '@/components/useToday';
import {
  deleteEntry,
  getDay,
  getDayTotals,
  insertEntry,
  type LogEntry,
  relog,
} from '@/db/repos/logEntries';
import { getTargetForDay, type Target } from '@/db/repos/targets';
import { addDays, toDayKey } from '@/domain/dates';
import type { Nutrients } from '@/domain/types';

interface DayLog {
  day: string;
  entries: LogEntry[];
  totals: Nutrients | null;
  /** The target in force that day, if any was set by then. */
  target: Target | null;
}

export default function HomeScreen() {
  const db = useDb();
  const { colors } = useTheme();
  const today = useToday();
  /** `null` follows today, so the screen moves on after midnight. */
  const [pastDay, setPastDay] = useState<string | null>(null);
  const day = pastDay ?? today;

  const [log, setLog] = useState<DayLog | null>(null);
  const [deleted, setDeleted] = useState<LogEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const busy = useRef(false);

  const load = useCallback(async () => {
    const request = ++latest.current;
    try {
      const [entries, totals, target] = await Promise.all([
        getDay(db, day),
        getDayTotals(db, day),
        getTargetForDay(db, day),
      ]);
      // A slower, older request must not replace a newer day.
      if (request === latest.current) setLog({ day, entries, totals, target });
    } catch (reason) {
      setError(String(reason));
    }
  }, [db, day]);

  useFocusEffect(
    useCallback(() => {
      load();
      // Undo is only offered until the screen or the day is left.
      return () => {
        setDeleted(null);
        setError(null);
      };
    }, [load]),
  );

  /** One change at a time, so a double tap cannot log twice. */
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

  const remove = (entry: LogEntry) =>
    change(async () => {
      await deleteEntry(db, entry.id);
      setDeleted(entry);
    });

  const undo = (entry: LogEntry) =>
    change(async () => {
      await insertEntry(db, entry);
      setDeleted(null);
    });

  const goTo = (next: string) => setPastDay(next >= today ? null : next);
  const shown = log?.day === day ? log : null;
  const text = { color: colors.text };

  const dayButton = (label: string, symbol: string, target: string, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => goTo(target)}
      style={[styles.dayButton, disabled && styles.disabled]}>
      <Text style={[styles.arrow, { color: colors.primary }]}>{symbol}</Text>
    </Pressable>
  );

  return (
    <View style={styles.fill}>
      <Stack.Screen
        options={{
          title: 'Macro',
          headerRight: () => (
            <Link href="/settings" style={[styles.headerLink, { color: colors.primary }]}>
              Settings
            </Link>
          ),
        }}
      />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        data={shown?.entries ?? []}
        keyExtractor={(entry) => entry.id}
        ListHeaderComponent={
          <View>
            <View style={styles.days}>
              {dayButton('Previous day', '‹', addDays(day, -1))}
              <Text accessibilityRole="header" style={[styles.day, text]}>
                {formatDay(day, today)}
              </Text>
              {dayButton('Next day', '›', addDays(day, 1), day === today)}
            </View>
            {shown && (
              <ProgressSummary totals={shown.totals} targets={shown.target ?? undefined} />
            )}
            <View style={styles.links}>
              <Link href="/weight" style={[styles.headerLink, { color: colors.primary }]}>
                Weight
              </Link>
              <Link href="/goals" style={[styles.headerLink, { color: colors.primary }]}>
                Goal
              </Link>
            </View>
          </View>
        }
        ListEmptyComponent={
          shown ? (
            <Text style={[styles.message, text]}>Nothing logged.</Text>
          ) : (
            <ActivityIndicator accessibilityLabel="Loading" />
          )
        }
        renderItem={({ item }) => (
          <FoodRow
            title={item.food.name}
            detail={`${formatAmount(item.amount, item.unit)} · ${formatKcal(item.totals.kcal)} kcal · ${formatMacros(item.totals)}`}
            onPress={() => router.push({ pathname: '/review', params: { entry: item.id } })}
            // The date is read now, in case midnight passed with the screen open.
            onRelog={() => change(() => relog(db, item.id, pastDay ?? toDayKey(new Date())))}
            swipeAction={{ label: 'Delete', run: () => remove(item) }}
          />
        )}
        ListFooterComponent={
          __DEV__ ? (
            <Link href="/dev/health" style={[styles.devLink, { color: colors.primary }]}>
              Health diagnostic
            </Link>
          ) : undefined
        }
      />
      {!!error && <Text style={[styles.message, { color: colors.notification }]}>{error}</Text>}
      {deleted && (
        <View style={[styles.undo, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.undoText, text]}>Deleted {deleted.food.name}</Text>
          <Pressable accessibilityRole="button" onPress={() => undo(deleted)} style={styles.undoButton}>
            <Text style={[styles.undoLabel, { color: colors.primary }]}>Undo</Text>
          </Pressable>
        </View>
      )}
      <AddButton
        title="Add food"
        onPress={() =>
          // Today is left out, so the entry gets the day it is actually saved on.
          router.push({ pathname: '/add', params: pastDay ? { day: pastDay } : {} })
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  days: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  day: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600' },
  dayButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  arrow: { fontSize: 28 },
  disabled: { opacity: 0.3 },
  message: { paddingHorizontal: 16, paddingVertical: 12, fontSize: 15, textAlign: 'center' },
  undo: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingLeft: 16,
  },
  undoText: { flex: 1, fontSize: 15 },
  undoButton: { minWidth: 64, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  undoLabel: { fontSize: 17, fontWeight: '600' },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 24 },
  headerLink: { fontSize: 17, padding: 12 },
  devLink: { fontSize: 15, padding: 16, textAlign: 'center' },
});
