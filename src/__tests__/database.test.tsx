import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { DatabaseProvider } from '@/components/DatabaseProvider';
import { openAppDb } from '@/db/client';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('@/testUtils/routerMock').routerMock);
jest.mock('@/db/client', () => ({ openAppDb: jest.fn() }));

test('shows the error, not a blank screen, when the database cannot open', async () => {
  jest.mocked(openAppDb).mockRejectedValue(new Error('disk is broken'));
  await render(
    <DatabaseProvider>
      <Text>screens</Text>
    </DatabaseProvider>,
  );

  expect(await screen.findByText('disk is broken')).toBeOnTheScreen();
  expect(screen.queryByText('screens')).toBeNull();
});
