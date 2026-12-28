// Every food input ends here.
import { Stack, useLocalSearchParams, useTheme } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { AmountForm } from '@/components/AmountForm';
import { useDb } from '@/components/DatabaseProvider';
import { FoodForm } from '@/components/FoodForm';
import type { Db } from '@/db/createDb';
import { findFoodBySource } from '@/db/repos/foods';
import { getEntry, type LogEntry } from '@/db/repos/logEntries';
import { emptyDraft, getDraft, type ReviewInput } from '@/services/drafts';

type Loaded = { entry: LogEntry } | { input: ReviewInput } | { problem: string };

async function load(db: Db, draftId?: string, entryId?: string): Promise<Loaded> {
  if (entryId) {
    const entry = await getEntry(db, entryId);
    return entry ? { entry } : { problem: 'This entry no longer exists.' };
  }
  const input = (draftId ? getDraft(draftId) : undefined) ?? { draft: emptyDraft() };
  const { draft, foodId } = input;
  if (!foodId && draft.sourceId) {
    // A food seen before: use the owner's copy, so their corrections are kept.
    const known = await findFoodBySource(db, draft.source, draft.sourceId);
    if (known) return { input: { ...input, draft: known, foodId: known.id, isSaved: known.isSaved } };
  }
  return { input };
}

export default function ReviewScreen() {
  const db = useDb();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ draft?: string; entry?: string; day?: string }>();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    load(db, params.draft, params.entry).then(setLoaded, (error) =>
      setLoaded({ problem: String(error) }),
    );
  }, [db, params.draft, params.entry]);

  return (
    <>
      <Stack.Screen options={{ title: params.entry ? 'Edit entry' : 'Review food' }} />
      {loaded && 'input' in loaded && <FoodForm input={loaded.input} day={params.day} />}
      {loaded && 'entry' in loaded && <AmountForm entry={loaded.entry} />}
      {loaded && 'problem' in loaded && (
        <ScrollView contentInsetAdjustmentBehavior="automatic">
          <Text style={[styles.problem, { color: colors.text }]}>{loaded.problem}</Text>
        </ScrollView>
      )}
    </>
  );
}

const styles = StyleSheet.create({ problem: { padding: 16, fontSize: 17 } });
