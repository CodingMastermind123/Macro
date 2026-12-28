import { useTheme } from 'expo-router';
import { createContext, type ReactNode, use, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { openAppDb } from '@/db/client';
import type { Db } from '@/db/createDb';

export const DbContext = createContext<Db | null>(null);

export function useDb(): Db {
  const db = use(DbContext);
  if (!db) throw new Error('useDb needs a DatabaseProvider above it.');
  return db;
}

/** Renders nothing that could use the database until it is open and migrated. */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const [db, setDb] = useState<Db | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    openAppDb().then(setDb, (reason) =>
      setError(reason instanceof Error ? reason.message : String(reason)),
    );
  }, []);

  if (error !== null) {
    return (
      <ScrollView contentContainerStyle={styles.center}>
        <Text style={[styles.title, { color: colors.text }]}>Macro could not open its data</Text>
        <Text selectable style={{ color: colors.text }}>
          {error}
        </Text>
      </ScrollView>
    );
  }
  if (!db) {
    return (
      <View style={styles.center}>
        <ActivityIndicator accessibilityLabel="Loading" />
      </View>
    );
  }
  return <DbContext value={db}>{children}</DbContext>;
}

const styles = StyleSheet.create({
  center: { flexGrow: 1, flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 20, fontWeight: '600' },
});
