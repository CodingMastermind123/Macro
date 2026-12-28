import { useRef, useState } from 'react';

/**
 * Runs a save at most once at a time. The ref blocks a second tap that arrives
 * before React has re-rendered. After success it stays blocked, because the
 * screen is closing.
 */
export function useSaveOnce() {
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(task: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      await task();
    } catch (reason) {
      busy.current = false;
      setSaving(false);
      setError(`Not saved. ${reason instanceof Error ? reason.message : String(reason)}`);
    }
  }

  return { save, saving, error };
}
