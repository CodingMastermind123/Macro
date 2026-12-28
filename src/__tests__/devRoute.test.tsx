import { render, screen } from '@testing-library/react-native';

import HealthDiagnosticRoute from '@/app/dev/health';

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    Redirect: ({ href }: { href: string }) => <Text>redirect to {href}</Text>,
    Stack: { Screen: () => null },
    useTheme: () => ({ colors: { text: '#000' } }),
  };
});
jest.mock('@/services/health/healthkit', () => ({}));

test('a Release build sends the diagnostic route Home', async () => {
  const globals = global as unknown as { __DEV__: boolean };
  const dev = globals.__DEV__;
  globals.__DEV__ = false;
  try {
    await render(<HealthDiagnosticRoute />);
    expect(screen.getByText('redirect to /')).toBeOnTheScreen();
  } finally {
    globals.__DEV__ = dev;
  }
});
