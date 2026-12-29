import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import SettingsScreen from '@/app/settings';
import { DbContext } from '@/components/DatabaseProvider';
import { openTestDb } from '@/db/testDb';
import * as backup from '@/services/backup';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('@/testUtils/routerMock').routerMock);
jest.mock('@/services/backup', () => ({
  exportBackup: jest.fn(),
  exportCsv: jest.fn(),
  pickBackup: jest.fn(),
  restoreBackup: jest.fn(),
}));

const mocked = jest.mocked(backup);

beforeEach(() => jest.clearAllMocks());

async function open() {
  await render(
    <DbContext value={await openTestDb()}>
      <SettingsScreen />
    </DbContext>,
  );
}

test('restores only after the owner confirms replacing everything', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mocked.pickBackup.mockResolvedValue({
    formatVersion: 1,
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    tables: {
      foods: [],
      log_entries: [],
      app_state: [],
      profile: [],
      goals: [],
      targets: [],
      weight_entries: [],
    },
  });
  await open();

  await fireEvent.press(screen.getByRole('button', { name: 'Restore from backup' }));
  await waitFor(() => expect(alert).toHaveBeenCalledWith('Replace all data?', expect.any(String), expect.any(Array)));
  expect(mocked.restoreBackup).not.toHaveBeenCalled();

  await act(async () => alert.mock.calls[0][2]?.[1].onPress?.());
  expect(mocked.restoreBackup).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Restored.')).toBeOnTheScreen();
});

test('shows why an export or a file failed', async () => {
  mocked.pickBackup.mockRejectedValue(new Error('This is not a usable Macro backup: unknown format.'));
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Restore from backup' }));
  expect(await screen.findByText(/unknown format/)).toBeOnTheScreen();
});
