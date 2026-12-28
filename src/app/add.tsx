import { router, Stack, useFocusEffect, useLocalSearchParams, useTheme } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AddButton } from '@/components/AddButton';
import { useDb } from '@/components/DatabaseProvider';
import { FoodRow } from '@/components/FoodRow';
import { BASIS_NAMES, formatAmount, formatKcal } from '@/components/format';
import { useSaveOnce } from '@/components/useSaveOnce';
import { archiveFood, type Food, getSavedFoods } from '@/db/repos/foods';
import { getRecentFoods, type RecentFood, relog } from '@/db/repos/logEntries';
import { toDayKey } from '@/domain/dates';
import { putDraft, type ReviewInput } from '@/services/drafts';

const RECENT_LIMIT = 10;

interface Lists {
  recents: RecentFood[];
  saved: Food[];
}

export default function AddScreen() {
  const db = useDb();
  const { colors } = useTheme();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const [lists, setLists] = useState<Lists | null>(null);
  const [loadError, setError] = useState<string | null>(null);
  const { save, error } = useSaveOnce();

  const load = useCallback(async () => {
    try {
      const [recents, saved] = await Promise.all([
        getRecentFoods(db, RECENT_LIMIT),
        getSavedFoods(db),
      ]);
      setLists({ recents, saved });
    } catch (reason) {
      setError(String(reason));
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const review = (input?: ReviewInput) =>
    router.push({
      pathname: '/review',
      params: { ...(input && { draft: putDraft(input) }), ...(day && { day }) },
    });

  const reviewFood = (food: Food, last?: RecentFood['lastEntry']) =>
    review({
      draft: food,
      foodId: food.id,
      isSaved: food.isSaved,
      amount: last?.amount,
      unit: last?.unit,
    });

  const logAgain = (entryId: string) =>
    save(async () => {
      await relog(db, entryId, day ?? toDayKey(new Date()));
      router.dismissTo('/');
    });

  const confirmRemove = (food: Food) =>
    Alert.alert(
      `Remove ${food.name}?`,
      'It leaves My foods and Recent. Days you already logged do not change.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            archiveFood(db, food.id).then(load, (reason) => setError(String(reason)));
          },
        },
      ],
    );

  const heading = [styles.heading, { color: colors.text }];
  const problem = error ?? loadError;

  return (
    <View style={styles.fill}>
      <Stack.Screen options={{ title: 'Add food' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic">
        {!!problem && <Text style={[styles.message, { color: colors.notification }]}>{problem}</Text>}
        {!!lists?.recents.length && (
          <View>
            <Text accessibilityRole="header" style={heading}>
              Recent
            </Text>
            {lists.recents.map(({ food, lastEntry }) => (
              <FoodRow
                key={food.id}
                title={food.name}
                detail={`${formatAmount(lastEntry.amount, lastEntry.unit)} · ${formatKcal(lastEntry.totals.kcal)} kcal`}
                onPress={() => reviewFood(food, lastEntry)}
                onRelog={() => logAgain(lastEntry.id)}
              />
            ))}
          </View>
        )}
        {!!lists?.saved.length && (
          <View>
            <Text accessibilityRole="header" style={heading}>
              My foods
            </Text>
            {lists.saved.map((food) => (
              <FoodRow
                key={food.id}
                title={food.name}
                detail={[food.brand, `${formatKcal(food.kcal)} kcal ${BASIS_NAMES[food.basis].toLowerCase()}`]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() =>
                  reviewFood(food, lists.recents.find((r) => r.food.id === food.id)?.lastEntry)
                }
                swipeAction={{ label: 'Remove', run: () => confirmRemove(food) }}
              />
            ))}
          </View>
        )}
        {lists && lists.recents.length === 0 && lists.saved.length === 0 && (
          <Text style={[styles.message, { color: colors.text }]}>
            Foods you log will show up here.
          </Text>
        )}
      </ScrollView>
      <AddButton title="Enter manually" onPress={() => review()} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  heading: { fontSize: 15, fontWeight: '700', paddingHorizontal: 16, paddingVertical: 8 },
  message: { padding: 16, fontSize: 15, textAlign: 'center' },
});
