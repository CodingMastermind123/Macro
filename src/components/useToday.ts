import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { toDayKey } from '@/domain/dates';

/** Today's day key, rechecked when the screen or the app comes back. */
export function useToday(): string {
  const [today, setToday] = useState(() => toDayKey(new Date()));
  const check = useCallback(() => setToday(toDayKey(new Date())), []);

  useFocusEffect(check);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, [check]);

  return today;
}
