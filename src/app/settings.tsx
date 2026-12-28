import { Stack, useTheme } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { useDb } from '@/components/DatabaseProvider';
import { type Backup, exportBackup, exportCsv, pickBackup, restoreBackup } from '@/services/backup';

const messageOf = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

export default function SettingsScreen() {
  const db = useDb();
  const { colors } = useTheme();
  const [status, setStatus] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const busy = useRef(false);

  async function run(task: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setStatus(null);
    try {
      await task();
    } catch (reason) {
      setStatus(messageOf(reason));
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }

  const confirmRestore = (backup: Backup) =>
    Alert.alert(
      'Replace all data?',
      `Everything in Macro now is replaced by the backup from ${new Date(backup.exportedAt).toLocaleString()}, ` +
        `with ${backup.tables.log_entries.length} log entries. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Replace',
          style: 'destructive',
          onPress: () =>
            run(async () => {
              await restoreBackup(db, backup);
              setStatus('Restored.');
            }),
        },
      ],
    );

  const text = { color: colors.text };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Settings' }} />
      <Text accessibilityRole="header" style={[styles.heading, text]}>
        Backup
      </Text>
      <Text style={text}>
        Your data is only on this phone. Save a backup to Files or iCloud Drive regularly.
      </Text>
      <Button title="Export backup" onPress={() => run(() => exportBackup(db))} disabled={working} />
      <Button
        title="Export log as CSV"
        onPress={() => run(() => exportCsv(db))}
        disabled={working}
        secondary
      />
      <Button
        title="Restore from backup"
        onPress={() =>
          run(async () => {
            const backup = await pickBackup();
            if (backup) confirmRestore(backup);
          })
        }
        disabled={working}
        secondary
      />
      {!!status && (
        <Text accessibilityRole="alert" style={text}>
          {status}
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  heading: { fontSize: 20, fontWeight: '600' },
});
